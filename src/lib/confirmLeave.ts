/** Asks before a back button breaks something: the host's closes the room for everyone, a player's leaves a running game. */
export function confirmLeave(isHost: boolean, people: number, status = 'waiting') {
  if (status === 'finished' || people < 2 || (!isHost && status === 'waiting')) return true;
  return window.confirm(isHost ? 'إذا رجعت بتتسكّر الغرفة على الكل. بدك ترجع؟' : 'إذا رجعت بتطلع من اللعبة. بدك ترجع؟');
}
