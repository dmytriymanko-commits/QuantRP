// The languages of the program. The code is written in Ukrainian; T gives the same text in the chosen language.
import { EN } from "./en.js";

export const LANGS = { uk: "Українська", en: "English" };
export let lang = "uk";
export const setLang = (to) => { lang = Object.hasOwn(LANGS, to) ? to : "uk"; };
/** T("Зберегти") or T`Версія ${v}`. A text without a translation stays as it is. */
export function T(text, ...values) {
  const key = typeof text === "string" ? text : text.join("{}");
  const said = lang === "en" && Object.hasOwn(EN, key) ? EN[key] : key;
  return values.length ? said.split("{}").map((part, i) => i ? `${values[i - 1]}${part}` : part).join("") : said;
}
/** The locale for dates and numbers. */
export const locale = () => lang === "en" ? "en-GB" : "uk-UA";
