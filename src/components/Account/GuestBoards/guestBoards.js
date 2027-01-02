import { DEFAULT_BOARDS } from '../../../helpers';
import { isLogged } from '../../App/App.selectors';

export const SIGN_IN_CANCELLED = 'sign_in_cancelled';

const DEFAULT_DATES = new Map(
  Object.values(DEFAULT_BOARDS)
    .flat()
    .map(({ id, lastEdited }) => [id, lastEdited])
);

// Every change gives a board a new date
const isUntouchedDefault = ({ id, lastEdited }) =>
  DEFAULT_DATES.has(id) && DEFAULT_DATES.get(id) === lastEdited;

// What someone made or changed on this device without signing in
export function getGuestBoards(state) {
  if (isLogged(state)) return [];
  return (state.board?.boards || []).filter(
    (board) => board && !isUntouchedDefault(board)
  );
}

let ask = null;

// The dialog says here how to ask the user. Returns how to take that back.
export function onAskAboutGuestBoards(callback) {
  ask = callback;
  return () => {
    if (ask === callback) ask = null;
  };
}

// Signing in to an account with boards of its own takes the boards of guests off this device. Rejects if the user
// would rather not sign in.
export async function confirmLosingGuestBoards(state) {
  const boards = getGuestBoards(state);
  if (!boards.length || !ask || (await ask(boards))) return;
  throw Object.assign(new Error(SIGN_IN_CANCELLED), {
    code: SIGN_IN_CANCELLED
  });
}
