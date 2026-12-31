/** The state of a navigation to Home that asks for its composer: the "+" of the bottom tab bar (NAV-05). */
export const NEW_POST_STATE = { isNewPost: true };

export function isNewPostRequest(state: unknown): boolean {
  return (state as Partial<typeof NEW_POST_STATE> | null)?.isNewPost === true;
}
