// Todo's browser script, run while the page parses: Datastar attributes call these as `todoView.<name>`.
import {
  attachPhotos, addSubtask, dateValue, edit, field, hasTag, hint, isBlank, listHTML, moveTo, noTags, openTask, parseLines, pendingPhotos, payload, photos,
  quickDue, removeNotePhoto, removePhoto, repeatInput, repeatValue, save, setDoneOpen, setNotes, setRepeat, setTaskRef, toggle, toggled, toggleTag, upload, withExtras, withPhotos, fit,
} from "./list.ts";

setTaskRef((globalThis.document?.currentScript as HTMLScriptElement | null | undefined)?.dataset.task ?? "");

Object.assign(globalThis, {
  todoView: {
    attachPhotos, addSubtask, dateValue, edit, field, hasTag, hint, isBlank, listHTML, moveTo, noTags, openTask, parseLines, pendingPhotos, payload, photos,
    quickDue, removeNotePhoto, removePhoto, repeatInput, repeatValue, save, setDoneOpen, setNotes, setRepeat, toggle, toggled, toggleTag, upload, withExtras, withPhotos, fit,
  },
});
