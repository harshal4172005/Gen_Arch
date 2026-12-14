// GUEST ACCESS: what a guest sees by Generate. "2 free designs left" while they have some; when they are used up, Generate
// becomes this card: Call and WhatsApp GenArch (the WhatsApp message is pre-filled with their name). History, compare and
// share keep working. The count comes from the server (GET /api/auth/quota), which also refuses the 4th picture.
import { useStore } from '../store';
import { PHONE_GENARCH, PHONE_GENARCH_DIGITS } from '../auth';

export const guestLeftLine = (left: number) => `${left} free ${left === 1 ? 'design' : 'designs'} left`;

export function GuestOut({ limit }: { limit: number }) {
  const name = useStore((s) => s.lead?.name) ?? '';
  // was: const msg = `Hi GenArch, I tried the AI studio at the expo. My name is ${name.trim() || 'a guest'}.`;
  const msg = `Hi GenArch, I tried the AI studio. My name is ${name.trim() || 'a guest'}. I'd like to know more plans.`;
  return (
    <div className="guest-out" role="status" data-testid="guest-out">
      <b>You've used your {limit} free designs.</b>
      {/* was: <p>Let GenArch design your whole home{firstName(name) ? `, ${firstName(name)}` : ''}.</p> */}
      <p>Contact us for more plans.</p>
      {PHONE_GENARCH_DIGITS ? <div className="go-row">
        <a className="btn pri" href={`tel:+${PHONE_GENARCH_DIGITS}`} data-testid="guest-call">Call {PHONE_GENARCH}</a>
        <a className="btn wa" href={`https://wa.me/${PHONE_GENARCH_DIGITS}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener" data-testid="guest-whatsapp">WhatsApp</a>
      </div> : <p>GenArch contact details will be available soon.</p>}
    </div>
  );
}
