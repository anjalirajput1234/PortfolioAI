// Typed API client storing Firebase ID token provider strictly in memory

let inMemoryAuthToken: string | null = null;
let tokenProvider: (() => Promise<string | null>) | null = null;

export function setAuthToken(token: string | null) {
  inMemoryAuthToken = token;
}

export function registerTokenProvider(provider: () => Promise<string | null>) {
  tokenProvider = provider;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export async function resolveFreshAuthToken(): Promise<string | null> {
  if (tokenProvider) {
    try {
      const fresh = await tokenProvider();
      if (fresh) {
        inMemoryAuthToken = fresh;
        return fresh;
      }
    } catch {
      // fall back to cached token
    }
  }
  return inMemoryAuthToken;
}

export class ApiError extends Error {
  public status: number;
  public code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const DEFAULT_REQUEST_TIMEOUT_MS = 95000;

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<T> {
  const token = await resolveFreshAuthToken();
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      headers,
      credentials: 'include',
      signal: options.signal || controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'The request timed out while waiting for the server. Please try again.',
        408,
        'TIMEOUT'
      );
    }
    throw new ApiError(
      'Network error while communicating with the server. Please check your connection and retry.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    let code: string | undefined;
    try {
      const data = (await response.json()) as {
        error?: string;
        message?: string;
        code?: string;
      };
      errorMessage = data.error || data.message || errorMessage;
      code = data.code;
    } catch {
      // ignore non-json errors
    }
    throw new ApiError(errorMessage, response.status, code);
  }

  if (response.status === 204) {
    return {} as T;
  }
  return (await response.json()) as T;
}

export async function uploadFileWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<T> {
  const token = await resolveFreshAuthToken();
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path, true);
    xhr.withCredentials = true;
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as T & {
          error?: string;
          code?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          reject(
            new ApiError(
              parsed.error || `Upload failed (${xhr.status})`,
              xhr.status,
              parsed.code
            )
          );
        }
      } catch {
        reject(new ApiError(`Upload failed (${xhr.status})`, xhr.status));
      }
    };

    xhr.ontimeout = () => {
      reject(
        new ApiError(
          'Resume upload and analysis timed out. Please retry.',
          408,
          'TIMEOUT'
        )
      );
    };

    xhr.onabort = () => {
      reject(new ApiError('Resume upload was cancelled.', 0, 'ABORTED'));
    };

    xhr.onerror = () => {
      reject(new ApiError('Network error during file upload.', 0, 'NETWORK_ERROR'));
    };

    xhr.send(formData);
  });
}

export interface StreamProgressEvent {
  type: 'progress' | 'complete' | 'error';
  stage?: 'parsing' | 'ai_analyzing' | 'saving';
  progress?: number;
  message?: string;
  statusCode?: number;
  code?: string;
  error?: string;
}

export async function uploadResumeStreamWithProgress<T>(
  path: string,
  formData: FormData,
  callbacks: {
    onUploadProgress?: (percent: number) => void;
    onStageEvent?: (event: StreamProgressEvent) => void;
  },
  timeoutMs = 115000
): Promise<T> {
  const token = await resolveFreshAuthToken();
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path, true);
    xhr.withCredentials = true;
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    xhr.setRequestHeader('Accept', 'application/x-ndjson');
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    let cursor = 0;
    let finalResult: T | null = null;
    let streamError: ApiError | null = null;

    const processChunkedLines = (flushRemainder: boolean) => {
      const text = xhr.responseText || '';
      const slice = text.slice(cursor);
      const parts = slice.split('\n');
      const completeLines = flushRemainder ? parts : parts.slice(0, -1);

      if (!flushRemainder && parts.length > 1) {
        const consumedLen = slice.length - parts[parts.length - 1].length;
        cursor += consumedLen;
      } else if (flushRemainder) {
        cursor = text.length;
      }

      for (const rawLine of completeLines) {
        const line = rawLine.trim();
        if (!line) continue;
        try {
          const evt = JSON.parse(line) as StreamProgressEvent & T;
          if (evt.type === 'progress') {
            callbacks.onStageEvent?.(evt);
          } else if (evt.type === 'complete') {
            callbacks.onStageEvent?.(evt);
            finalResult = evt as T;
          } else if (evt.type === 'error') {
            streamError = new ApiError(
              evt.error || 'Resume processing failed.',
              evt.statusCode || 500,
              evt.code
            );
          }
        } catch {
          // Wait for complete line
        }
      }
    };

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        callbacks.onUploadProgress?.(
          Math.round((ev.loaded / ev.total) * 100)
        );
      }
    };

    xhr.onprogress = () => {
      processChunkedLines(false);
    };

    xhr.onload = () => {
      processChunkedLines(true);

      if (streamError) {
        reject(streamError);
        return;
      }
      if (finalResult) {
        resolve(finalResult);
        return;
      }

      // Fallback if server returned standard non-streamed JSON
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as T & {
          error?: string;
          code?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          reject(
            new ApiError(
              parsed.error || `Upload failed (${xhr.status})`,
              xhr.status,
              parsed.code
            )
          );
        }
      } catch {
        reject(
          new ApiError(
            `Unexpected server response (${xhr.status}). Please try again.`,
            xhr.status
          )
        );
      }
    };

    xhr.ontimeout = () => {
      reject(
        new ApiError(
          'Resume parsing and Gemini AI analysis timed out. Please try again.',
          408,
          'TIMEOUT'
        )
      );
    };

    xhr.onabort = () => {
      reject(new ApiError('Resume upload was cancelled.', 0, 'ABORTED'));
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          'Network error while uploading your resume. Check your connection and retry.',
          0,
          'NETWORK_ERROR'
        )
      );
    };

    xhr.send(formData);
  });
}
