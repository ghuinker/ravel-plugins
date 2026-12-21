// Notes' browser script, run while the page parses: Datastar attributes call these as `notesView.<name>`.
import { addTitle, count, edit, editedAt, field, hasTag, isChecklist, leaving, listHTML, longFirst, noTags, resetChecks, savedView, saveView, tagCount, tagValue, toggleTag } from "./list.ts";

Object.assign(globalThis, {
  notesView: {
    addTitle, count, edit, editedAt, field, hasTag, isChecklist, leaving, listHTML, longFirst, noTags, resetChecks, savedView, saveView, tagCount, tagValue, toggleTag,
  },
});
