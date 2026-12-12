// The Start here card's script: opens the first chat for a member and keeps its prompt out of the transcript.
type ChatClient = { send(id: string, text: string): Promise<unknown> };
type ChatElement = HTMLElement & { renderEntry?: (entry: { role: string; text: string }) => null | undefined };

const MARK = "[Ravel welcome]";
const page = globalThis as typeof globalThis & { ravelChat?: ChatClient; startWelcome?: unknown };

function hide() {
  const chat = document.querySelector<ChatElement>("#claude-panel ravel-chat");
  if (chat && !chat.renderEntry) chat.renderEntry = (entry) => (entry.role === "you" && entry.text.startsWith(MARK) ? null : undefined);
}

page.startWelcome = {
  run(text: string, chat: string) {
    if (!page.ravelChat) return;
    hide();
    page.ravelChat.send(chat, text);
    setTimeout(hide, 100);
  },
};
