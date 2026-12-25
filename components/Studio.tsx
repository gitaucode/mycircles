import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { WebView } from 'react-native-webview';
import { SITE } from '../constants/server';
import { Ink } from '../constants/theme';

export type StudioHandle = { tell: (message: object) => void };
type Props = { onMessage: (message: any) => void; onFail: () => void };
const PIECE = 400_000; // one huge message can be dropped, so photos go over in pieces

// The editor page, inside the app.
export default forwardRef<StudioHandle, Props>(function Studio({ onMessage, onFail }, ref) {
  const web = useRef<WebView>(null);
  useImperativeHandle(ref, () => ({
    tell(message) {
      const text = JSON.stringify(message);
      for (let i = 0; i < text.length; i += PIECE) web.current?.injectJavaScript(`studio.piece(${JSON.stringify(text.slice(i, i + PIECE)).replace(/[\u2028\u2029]/g, ' ')});true;`);
      web.current?.injectJavaScript('studio.end();true;');
    },
  }), []);
  return (
    <WebView ref={web} source={{ uri: `${SITE}/studio/` }} style={{ flex: 1, backgroundColor: Ink.white }} javaScriptEnabled domStorageEnabled={false}
      originWhitelist={[SITE]} onShouldStartLoadWithRequest={(r) => r.url.startsWith(`${SITE}/studio/`)} setSupportMultipleWindows={false}
      scrollEnabled={false} overScrollMode="never" bounces={false} textZoom={100} keyboardDisplayRequiresUserAction={false}
      onMessage={(e) => { try { onMessage(JSON.parse(e.nativeEvent.data)); } catch { /* not ours */ } }}
      onError={onFail} onHttpError={onFail} onRenderProcessGone={onFail} />
  );
});
