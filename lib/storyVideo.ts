export type StoryInput = { title: string; circle: string; date: string; photos: { url: string; name: string }[] };

// Phones build the video in the web version only for now. The app shares a link instead.
export const canMakeVideo = false;
export async function makeStoryVideo(_story: StoryInput, _onProgress: (done: number) => void): Promise<File> {
  throw new Error('Not available here');
}
