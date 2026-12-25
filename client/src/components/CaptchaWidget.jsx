import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../api.js';

const SITE_KEY = import.meta.env.VITE_CAPTCHA_SITE_KEY || '';
const PROVIDER = import.meta.env.VITE_CAPTCHA_PROVIDER || 'svg';

/**
 * Unified CAPTCHA component:
 * - Renders Cloudflare Turnstile / hCaptcha if VITE_CAPTCHA_SITE_KEY is configured.
 * - Falls back to our HMAC-signed SVG math challenge in local dev or when site keys are omitted.
 */
const CaptchaWidget = forwardRef(function CaptchaWidget({ onChange, error }, ref) {
  const [challenge, setChallenge] = useState({ mode: 'svg', token: '', svg: '', loading: true, fetchError: '' });
  const [answer, setAnswer] = useState('');
  const widgetRef = useRef(null);

  const loadSvg = useCallback(async () => {
    setChallenge(c => ({ ...c, loading: true, fetchError: '' }));
    setAnswer('');
    try {
      const data = await api('/auth/captcha');
      setChallenge({ mode: data.mode, token: data.token, svg: data.svg, loading: false, fetchError: '' });
      onChange({ captchaToken: data.token, captchaAnswer: '' });
    } catch (err) {
      setChallenge(c => ({ ...c, loading: false, fetchError: err.message || 'Could not load CAPTCHA.' }));
    }
  }, [onChange]);

  useImperativeHandle(ref, () => ({
    refresh: loadSvg
  }), [loadSvg]);

  useEffect(() => {
    if (SITE_KEY && (PROVIDER === 'turnstile' || PROVIDER === 'hcaptcha')) {
      const scriptUrl = PROVIDER === 'turnstile'
        ? 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        : 'https://js.hcaptcha.com/1/api.js?render=explicit';
      const existing = document.querySelector(`script[src="${scriptUrl}"]`);
      const renderExternal = () => {
        if (!widgetRef.current) return;
        widgetRef.current.innerHTML = '';
        if (PROVIDER === 'turnstile' && window.turnstile) {
          window.turnstile.render(widgetRef.current, {
            sitekey: SITE_KEY,
            callback: token => onChange({ captchaToken: token, captchaAnswer: '' }),
            'expired-callback': () => onChange({ captchaToken: '', captchaAnswer: '' })
          });
        } else if (PROVIDER === 'hcaptcha' && window.hcaptcha) {
          window.hcaptcha.render(widgetRef.current, {
            sitekey: SITE_KEY,
            callback: token => onChange({ captchaToken: token, captchaAnswer: '' })
          });
        }
      };
      if (!existing) {
        const s = document.createElement('script');
        s.src = scriptUrl;
        s.async = true;
        s.onload = renderExternal;
        document.head.appendChild(s);
      } else {
        renderExternal();
      }
      setChallenge(c => ({ ...c, mode: PROVIDER, loading: false }));
      return;
    }
    loadSvg();
  }, [loadSvg, onChange]);

  if (SITE_KEY && (PROVIDER === 'turnstile' || PROVIDER === 'hcaptcha')) {
    return (
      <div className="captcha-box">
        <div className="captcha-header">
          <span className="captcha-title"><ShieldCheck size={15} /> Human Verification</span>
        </div>
        <div ref={widgetRef} />
        {error && <span className="field-error">{error}</span>}
      </div>
    );
  }

  return (
    <div className={`captcha-box ${error ? 'has-error' : ''}`}>
      <div className="captcha-header">
        <span className="captcha-title"><ShieldCheck size={15} /> Security Verification (CAPTCHA)</span>
        <button
          type="button"
          className="btn-icon-sm"
          onClick={loadSvg}
          title="Refresh security challenge"
          aria-label="Refresh security challenge"
        >
          <RefreshCw size={14} /> New code
        </button>
      </div>

      {challenge.loading ? (
        <div className="captcha-skeleton">Loading challenge…</div>
      ) : challenge.fetchError ? (
        <div className="field-error">
          {challenge.fetchError}{' '}
          <button type="button" className="link-btn" onClick={loadSvg}>Retry</button>
        </div>
      ) : (
        <div className="captcha-row">
          <div
            className="captcha-svg"
            aria-label="Math CAPTCHA image"
            dangerouslySetInnerHTML={{ __html: challenge.svg }}
          />
          <div className="captcha-input-wrap">
            <label htmlFor="captcha-answer" className="sr-only">Enter result</label>
            <input
              id="captcha-answer"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Answer"
              value={answer}
              onChange={e => {
                const v = e.target.value;
                setAnswer(v);
                onChange({ captchaToken: challenge.token, captchaAnswer: v });
              }}
            />
          </div>
        </div>
      )}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
});

export default CaptchaWidget;
