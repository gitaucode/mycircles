import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

export type StudioHandle = { tell: (message: object) => void };
type Props = { onMessage: (message: any) => void; onFail: () => void };

// The same page in the browser.
export default forwardRef<StudioHandle, Props>(function Studio({ onMessage }, ref) {
  const box = useRef<HTMLIFrameElement>(null);
  const hear = useRef(onMessage); hear.current = onMessage;
  useImperativeHandle(ref, () => ({ tell: (message) => box.current?.contentWindow?.postMessage(message, location.origin) }), []);
  useEffect(() => {
    const listen = (e: MessageEvent) => { if (e.source === box.current?.contentWindow && e.origin === location.origin) hear.current(e.data); };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, []);
  return <iframe ref={box} src="/studio/" title="Edit photo" allow="web-share" style={{ flex: 1, width: '100%', height: '100%', border: 0, background: '#0F0E12' }} />;
});
