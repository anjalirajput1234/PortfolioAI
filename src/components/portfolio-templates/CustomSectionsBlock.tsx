import React from 'react';
import type { PortfolioCustomSection } from '../../types';

interface CustomSectionsBlockProps {
  sections?: PortfolioCustomSection[];
  dark?: boolean;
  accent?: string;
  headingClass?: string;
}

export function CustomSectionsBlock({
  sections,
  dark = false,
  accent = '#4338ca',
  headingClass = 'text-lg font-semibold',
}: CustomSectionsBlockProps) {
  const visibleSections = (sections || []).filter(
    (s) => s.visible !== false && s.title.trim().length > 0
  );
  if (visibleSections.length === 0) return null;

  const borderCls = dark ? 'border-slate-800' : 'border-slate-200';
  const cardCls = dark
    ? 'border-slate-800 bg-slate-900/70 text-slate-200'
    : 'border-slate-200 bg-white text-slate-800';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-600';

  return (
    <>
      {visibleSections.map((sec) => (
        <section
          key={sec.id}
          id={`custom-${sec.id}`}
          className={`border-t py-10 ${borderCls}`}
        >
          <div className="grid gap-6 md:grid-cols-12">
            <div className="md:col-span-4">
              <h2 className={headingClass}>{sec.title}</h2>
              {sec.subtitle && (
                <p className={`mt-1 text-xs ${mutedCls}`}>{sec.subtitle}</p>
              )}
            </div>
            <div className="md:col-span-8 space-y-3">
              {sec.content && (
                <p
                  className={`whitespace-pre-line text-sm leading-relaxed ${
                    dark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  {sec.content}
                </p>
              )}
              {sec.items && sec.items.length > 0 && (
                <ul className="space-y-2">
                  {sec.items.map((item, idx) => (
                    <li
                      key={idx}
                      className={`rounded-xl border px-4 py-2.5 text-sm ${cardCls}`}
                    >
                      <span
                        className="mr-2 inline-block h-1.5 w-1.5 rounded-full align-middle"
                        style={{ backgroundColor: accent }}
                      />
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      ))}
    </>
  );
}
