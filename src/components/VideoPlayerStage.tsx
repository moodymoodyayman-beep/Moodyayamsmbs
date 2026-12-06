import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import { getStoredToken } from '../lib/api';
import type { LessonItem } from '../types';

interface VideoPlayerStageProps {
  lesson: LessonItem;
  courseTitle: string;
  studentCode?: string;
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '').trim();
      return id ? `https://www.youtube.com/embed/${id}?rel=0` : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}?rel=0`;
      if (u.pathname.startsWith('/embed/')) return url;
    }
  } catch {
    return null;
  }
  return null;
}

function getVimeoEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('vimeo.com')) {
      const parts = u.pathname.split('/').filter(Boolean);
      const id = parts[parts.length - 1];
      if (id && /^\d+$/.test(id)) {
        return `https://player.vimeo.com/video/${id}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function SampleLecturePlayer({ lesson, courseTitle }: { lesson: LessonItem; courseTitle: string }) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(12);

  useEffect(() => {
    setPlaying(false);
    setProgress(0);
  }, [lesson.id]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setPlaying(false);
          return 100;
        }
        return prev + 1;
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [playing]);

  return (
    <div className="relative w-full aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex flex-col justify-between p-5 sm:p-8 text-white select-none">
      <div className="flex items-center justify-between gap-4 text-xs text-slate-400">
        <span className="truncate">{courseTitle}</span>
        <span className="font-mono tabular-nums whitespace-nowrap">{lesson.duration_label || '15:00'}</span>
      </div>

      <div className="my-auto max-w-2xl mx-auto text-center space-y-4">
        <div className="text-xs font-medium text-amber-400 tracking-wide">
          عرض تفاعلي للدرس التجريبي · يمكنك رفع فيديوهاتك الفعلية من لوحة المدير
        </div>
        <h3 className="text-xl sm:text-2xl font-bold font-display text-white leading-snug text-balance">
          {lesson.title}
        </h3>
        {lesson.description && (
          <p className="text-sm text-slate-300 leading-relaxed max-w-xl mx-auto">
            {lesson.description}
          </p>
        )}

        <div className="pt-2 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            className="h-12 px-6 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{playing ? 'إيقاف مؤقت' : 'تشغيل العرض التجريبي'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setProgress(0);
            }}
            aria-label="إعادة التشغيل من البداية"
            className="h-12 w-12 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
          <span className="flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{playing ? 'قيد التشغيل' : 'متوقف'}</span>
          </span>
          <span>{progress}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={progress}
          aria-label="شريط تقدم الدرس"
          onChange={(e) => setProgress(Number(e.target.value))}
          className="w-full accent-amber-500 cursor-pointer"
        />
      </div>
    </div>
  );
}

export function VideoPlayerStage({ lesson, courseTitle, studentCode }: VideoPlayerStageProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playbackRate, setPlaybackRate] = useState(1);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, lesson.id]);

  if (lesson.video_type === 'sample') {
    return <SampleLecturePlayer lesson={lesson} courseTitle={courseTitle} />;
  }

  if (lesson.video_type === 'url') {
    const ytUrl = getYouTubeEmbedUrl(lesson.video_source);
    if (ytUrl) {
      return (
        <div className="w-full aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-800">
          <iframe
            src={ytUrl}
            title={lesson.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      );
    }

    const vimeoUrl = getVimeoEmbedUrl(lesson.video_source);
    if (vimeoUrl) {
      return (
        <div className="w-full aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-800">
          <iframe
            src={vimeoUrl}
            title={lesson.title}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      );
    }
  }

  const token = getStoredToken() || '';
  const videoSrc =
    lesson.video_type === 'upload'
      ? `/api/media/video/${lesson.id}?token=${encodeURIComponent(token)}`
      : lesson.video_source;

  return (
    <div className="space-y-3">
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="relative w-full aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-800 select-none"
      >
        <video
          ref={videoRef}
          key={`${lesson.id}-${videoSrc}`}
          src={videoSrc}
          controls
          controlsList="nodownload"
          disablePictureInPicture
          playsInline
          onContextMenu={(e) => e.preventDefault()}
          className="w-full h-full object-contain bg-black"
        />
        {studentCode && (
          <div
            aria-hidden="true"
            dir="ltr"
            className="pointer-events-none select-none absolute top-3 left-3 text-[11px] font-mono tabular-nums text-white/35 bg-black/25 px-2 py-0.5 rounded"
          >
            ID: {studentCode}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-4 px-1">
        <span className="text-xs text-slate-500">
          سرعة التشغيل:
        </span>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[1, 1.25, 1.5, 2].map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => setPlaybackRate(rate)}
              className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap ${
                playbackRate === rate
                  ? 'bg-white text-slate-900 font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
