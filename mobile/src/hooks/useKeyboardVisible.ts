// True while the on-screen keyboard is open. Used to hide the floating nav.

import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, () => setVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setVisible(false));

    // On web, react-native-web does not always send keyboard events. Watch
    // focus changes on text inputs as a fallback.
    let onFocusIn: (() => void) | null = null;
    let onFocusOut: (() => void) | null = null;
    const doc = (globalThis as { document?: Document }).document;
    if (Platform.OS === "web" && doc) {
      onFocusIn = () => {
        const active = doc.activeElement;
        const tag = active?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea") setVisible(true);
      };
      onFocusOut = () => setVisible(false);
      doc.addEventListener("focusin", onFocusIn);
      doc.addEventListener("focusout", onFocusOut);
    }

    return () => {
      showSub.remove();
      hideSub.remove();
      if (doc && onFocusIn && onFocusOut) {
        doc.removeEventListener("focusin", onFocusIn);
        doc.removeEventListener("focusout", onFocusOut);
      }
    };
  }, []);

  return visible;
}
