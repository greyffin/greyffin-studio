import { savedStore } from "./browser-storage";

interface PromptDraft {
  text: string;
  setText(text: string): void;
}

const promptDraft = (key: string) =>
  savedStore<PromptDraft, Pick<PromptDraft, "text">>(
    key,
    (setState, getState) => ({
      text: "",
      setText(text) {
        if (getState().text !== text) setState({ text });
      },
    }),
    (draft) => ({ text: draft.text }),
  );

/** Each surface keeps its own unsent prompt across reloads. */
export const useImagePrompt = promptDraft("greyffin.imagePrompt.v1");
export const useVideoPrompt = promptDraft("greyffin.videoPrompt.v1");
