import { useSyncExternalStore } from "react";
import { isLanguage, type Language } from "./language";

// The player's language choice, kept in localStorage. useSyncExternalStore
// reads an outside store safely: the server render uses "en", the browser
// then switches to the saved choice without a hydration error.

const KEY = "mini-worldos:language";
const CHANGE_EVENT = "mini-worldos:language-change";

function read(): Language {
  try {
    const value = localStorage.getItem(KEY);
    return isLanguage(value) ? value : "en";
  } catch {
    return "en";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange); // other tabs
  window.addEventListener(CHANGE_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function setLanguage(language: Language) {
  try {
    localStorage.setItem(KEY, language);
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, read, () => "en");
}
