import { idDict } from "./id";

export type Locale = "id";

const dictionaries = {
  id: idDict,
} as const;

export function getDictionary(locale: Locale = "id") {
  return dictionaries[locale];
}

export { idDict };
