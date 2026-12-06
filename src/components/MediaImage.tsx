import { useState } from 'react';
import { Film } from 'lucide-react';

interface MediaImageProps {
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}

export function MediaImage({ src, alt, className = '', style }: MediaImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#161a26] via-[#1b1829] to-[#11131a] text-[#a2a2b6] ${className}`}
        style={style}
        role="img"
        aria-label={alt}
      >
        <Film className="h-6 w-6 text-[#a78bfa]/75 mb-1.5" />
        <span className="px-3 text-center text-xs font-medium text-[#d4d4e2] truncate max-w-full">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      style={style}
    />
  );
}
