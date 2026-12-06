import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { resolveCourseCoverSrc } from '../lib/courseImages';

interface CourseCoverProps {
  coverImage: string;
  title: string;
  className?: string;
}

export function CourseCover({ coverImage, title, className = '' }: CourseCoverProps) {
  const [failed, setFailed] = useState(false);
  const src = resolveCourseCoverSrc(coverImage);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 text-slate-200 p-6 text-center select-none ${className}`}
      >
        <BookOpen className="w-8 h-8 text-amber-400 mb-3" aria-hidden="true" />
        <span className="text-sm font-medium text-slate-300 line-clamp-2">{title}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
