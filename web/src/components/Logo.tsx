// The GenArch logo, inline so it can turn mono (one colour, the text colour) in dark mode and on dark backgrounds.
import full from '../../public/brand/genarch-logo.svg?raw';
import mono from '../../public/brand/genarch-logo-mono.svg?raw';

/** h = height in px (the folded-space mark is 66 x 68). mono: always one colour (dark backgrounds). */
export function Logo({ h = 40, mono: m = false, className = '' }: { h?: number; mono?: boolean; className?: string }) {
  return (
    <span className={`logo${m ? ' mono' : ''} ${className}`} style={{ height: h, width: Math.round(h * 66 / 68) }} role="img" aria-label="GenArch"
      dangerouslySetInnerHTML={{ __html: (m ? mono : full).replace('role="img" aria-label="GenArch"', 'aria-hidden="true"') }} />
  );
}
