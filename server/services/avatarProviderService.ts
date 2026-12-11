import type {
  AvatarPresenterSettings,
  AvatarProviderStatus,
  AvatarProviderType,
} from '../../src/types/index.ts';

export interface VideoGenerationRequest {
  userId: string;
  script: string;
  avatarStyle: string;
  voice: string;
  language: string;
}

export interface VideoGenerationResult {
  status: 'awaiting_credentials' | 'generating' | 'video_ready' | 'failed';
  videoUrl: string;
  videoJobId?: string;
  message: string;
}

export interface AvatarProviderAdapter {
  readonly id: AvatarProviderType;
  isConfigured(): boolean;
  getStatus(): AvatarProviderStatus;
  generateVideo(req: VideoGenerationRequest): Promise<VideoGenerationResult>;
  checkStatus(jobId: string): Promise<VideoGenerationResult>;
}

class BrowserSpeechProvider implements AvatarProviderAdapter {
  public readonly id: AvatarProviderType = 'browser_speech';

  public isConfigured(): boolean {
    return true;
  }

  public getStatus(): AvatarProviderStatus {
    return {
      id: 'browser_speech',
      name: 'Interactive Text & Web Speech Presenter',
      description:
        'Built-in structured presenter with synchronized chapter cards and browser Web Speech API synthesis.',
      configured: true,
      requiresCredentials: false,
      capabilities: [
        'Section-by-section interactive walkthrough',
        'Browser speech synthesis playback',
        'Zero external API credentials required',
      ],
    };
  }

  public async generateVideo(): Promise<VideoGenerationResult> {
    return {
      status: 'video_ready',
      videoUrl: '',
      message: 'Browser speech and interactive text presenter is active.',
    };
  }

  public async checkStatus(): Promise<VideoGenerationResult> {
    return {
      status: 'video_ready',
      videoUrl: '',
      message: 'Browser speech presenter is ready.',
    };
  }
}

class HeyGenProvider implements AvatarProviderAdapter {
  public readonly id: AvatarProviderType = 'heygen';

  public isConfigured(): boolean {
    return Boolean(
      process.env.HEYGEN_API_KEY && process.env.HEYGEN_API_KEY.trim().length > 8
    );
  }

  public getStatus(): AvatarProviderStatus {
    return {
      id: 'heygen',
      name: 'HeyGen Video Avatar',
      description:
        'External AI video avatar rendering using HeyGen server-side API.',
      configured: this.isConfigured(),
      requiresCredentials: true,
      envVarName: 'HEYGEN_API_KEY',
      capabilities: [
        'Photorealistic studio video generation',
        'Multi-language lip-sync rendering',
      ],
    };
  }

  public async generateVideo(
    req: VideoGenerationRequest
  ): Promise<VideoGenerationResult> {
    const apiKey = process.env.HEYGEN_API_KEY;
    if (!apiKey || apiKey.trim().length <= 8) {
      return {
        status: 'awaiting_credentials',
        videoUrl: '',
        message:
          'HeyGen video generation requires HEYGEN_API_KEY in server environment secrets. Using interactive text & browser speech presenter until configured.',
      };
    }

    try {
      const response = await fetch('https://api.heygen.com/v2/video/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': apiKey,
        },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          video_inputs: [
            {
              character: {
                type: 'avatar',
                avatar_id: req.avatarStyle || 'default',
              },
              voice: {
                type: 'text',
                input_text: req.script.slice(0, 1500),
              },
            },
          ],
          dimension: { width: 1280, height: 720 },
        }),
      });
      if (!response.ok) {
        return {
          status: 'failed',
          videoUrl: '',
          message: `HeyGen API responded with status ${response.status}. Verify your HeyGen plan and avatar configuration.`,
        };
      }
      const data = (await response.json()) as {
        data?: { video_id?: string; video_url?: string };
      };
      return {
        status: data.data?.video_url ? 'video_ready' : 'generating',
        videoUrl: data.data?.video_url || '',
        videoJobId: data.data?.video_id,
        message: data.data?.video_url
          ? 'HeyGen video generated.'
          : 'HeyGen video render submitted. Polling render status automatically.',
      };
    } catch {
      return {
        status: 'failed',
        videoUrl: '',
        message: 'Unable to reach HeyGen API from server.',
      };
    }
  }

  public async checkStatus(jobId: string): Promise<VideoGenerationResult> {
    const apiKey = process.env.HEYGEN_API_KEY;
    if (!apiKey || apiKey.trim().length <= 8) {
      return {
        status: 'awaiting_credentials',
        videoUrl: '',
        message: 'HEYGEN_API_KEY is not configured.',
      };
    }
    try {
      const resp = await fetch(
        `https://api.heygen.com/v1/video_status.get?video_id=${encodeURIComponent(jobId)}`,
        {
          headers: { 'X-Api-Key': apiKey },
          signal: AbortSignal.timeout(15000),
        }
      );
      if (!resp.ok) {
        return {
          status: 'failed',
          videoUrl: '',
          videoJobId: jobId,
          message: `HeyGen status check failed (${resp.status}).`,
        };
      }
      const data = (await resp.json()) as {
        data?: { status?: string; video_url?: string; error?: string };
      };
      const st = data.data?.status;
      if (st === 'completed' && data.data?.video_url) {
        return {
          status: 'video_ready',
          videoUrl: data.data.video_url,
          videoJobId: jobId,
          message: 'HeyGen studio video is ready.',
        };
      }
      if (st === 'failed') {
        return {
          status: 'failed',
          videoUrl: '',
          videoJobId: jobId,
          message: data.data?.error || 'HeyGen render failed.',
        };
      }
      return {
        status: 'generating',
        videoUrl: '',
        videoJobId: jobId,
        message: 'HeyGen is still rendering your presenter video...',
      };
    } catch {
      return {
        status: 'generating',
        videoUrl: '',
        videoJobId: jobId,
        message: 'Checking HeyGen render job...',
      };
    }
  }
}

class DIDProvider implements AvatarProviderAdapter {
  public readonly id: AvatarProviderType = 'd_id';

  public isConfigured(): boolean {
    return Boolean(
      process.env.DID_API_KEY && process.env.DID_API_KEY.trim().length > 8
    );
  }

  public getStatus(): AvatarProviderStatus {
    return {
      id: 'd_id',
      name: 'D-ID Talking Presenter',
      description:
        'External talking-portrait synthesis using D-ID server-side API.',
      configured: this.isConfigured(),
      requiresCredentials: true,
      envVarName: 'DID_API_KEY',
      capabilities: [
        'Portrait-to-video talking presenter',
        'Server-side neural voice synthesis',
      ],
    };
  }

  public async generateVideo(
    req: VideoGenerationRequest
  ): Promise<VideoGenerationResult> {
    const apiKey = process.env.DID_API_KEY;
    if (!apiKey || apiKey.trim().length <= 8) {
      return {
        status: 'awaiting_credentials',
        videoUrl: '',
        message:
          'D-ID video generation requires DID_API_KEY in server environment secrets. Using interactive text & browser speech presenter until configured.',
      };
    }

    try {
      const response = await fetch('https://api.d-id.com/talks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${apiKey}`,
        },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          script: {
            type: 'text',
            input: req.script.slice(0, 1500),
          },
        }),
      });
      if (!response.ok) {
        return {
          status: 'failed',
          videoUrl: '',
          message: `D-ID API responded with status ${response.status}. Verify your D-ID credentials and source image.`,
        };
      }
      const data = (await response.json()) as { id?: string; result_url?: string };
      return {
        status: data.result_url ? 'video_ready' : 'generating',
        videoUrl: data.result_url || '',
        videoJobId: data.id,
        message: data.result_url
          ? 'D-ID video generated.'
          : 'D-ID talk render queued. Polling render status automatically.',
      };
    } catch {
      return {
        status: 'failed',
        videoUrl: '',
        message: 'Unable to reach D-ID API from server.',
      };
    }
  }

  public async checkStatus(jobId: string): Promise<VideoGenerationResult> {
    const apiKey = process.env.DID_API_KEY;
    if (!apiKey || apiKey.trim().length <= 8) {
      return {
        status: 'awaiting_credentials',
        videoUrl: '',
        message: 'DID_API_KEY is not configured.',
      };
    }
    try {
      const resp = await fetch(
        `https://api.d-id.com/talks/${encodeURIComponent(jobId)}`,
        {
          headers: { Authorization: `Basic ${apiKey}` },
          signal: AbortSignal.timeout(15000),
        }
      );
      if (!resp.ok) {
        return {
          status: 'failed',
          videoUrl: '',
          videoJobId: jobId,
          message: `D-ID status check failed (${resp.status}).`,
        };
      }
      const data = (await resp.json()) as {
        status?: string;
        result_url?: string;
        error?: { description?: string };
      };
      if (data.status === 'done' && data.result_url) {
        return {
          status: 'video_ready',
          videoUrl: data.result_url,
          videoJobId: jobId,
          message: 'D-ID talking presenter video is ready.',
        };
      }
      if (data.status === 'error' || data.status === 'rejected') {
        return {
          status: 'failed',
          videoUrl: '',
          videoJobId: jobId,
          message: data.error?.description || 'D-ID talk generation failed.',
        };
      }
      return {
        status: 'generating',
        videoUrl: '',
        videoJobId: jobId,
        message: 'D-ID is rendering your talking presenter video...',
      };
    } catch {
      return {
        status: 'generating',
        videoUrl: '',
        videoJobId: jobId,
        message: 'Checking D-ID render job...',
      };
    }
  }
}

const adapters: Record<AvatarProviderType, AvatarProviderAdapter> = {
  browser_speech: new BrowserSpeechProvider(),
  heygen: new HeyGenProvider(),
  d_id: new DIDProvider(),
};

export function getAllAvatarProviderStatuses(): AvatarProviderStatus[] {
  return [
    adapters.browser_speech.getStatus(),
    adapters.heygen.getStatus(),
    adapters.d_id.getStatus(),
  ];
}

export function getAvatarAdapter(
  provider: AvatarProviderType
): AvatarProviderAdapter {
  return adapters[provider] || adapters.browser_speech;
}

export function getDefaultAvatarSettings(
  userId: string,
  fullName: string
): AvatarPresenterSettings {
  return {
    userId,
    provider: 'browser_speech',
    avatarStyle: 'studio_portrait',
    voice: 'default',
    language: 'en-US',
    script: `Hello, I am ${fullName || 'a candidate'}. Welcome to my portfolio. Explore my featured projects, technical skills, and work experience below.`,
    sectionScripts: {
      intro: `Hello, I am ${fullName || 'a candidate'}. Welcome to my interactive portfolio.`,
      skills: 'Here is an overview of my core skills and technical competencies.',
      experience: 'Let me walk you through my professional experience and impact.',
      projects: 'These featured projects demonstrate how I solve real problems.',
    },
    enabledOnPublic: true,
    generationStatus: 'ready_browser',
    videoUrl: '',
    updatedAt: new Date().toISOString(),
  };
}
