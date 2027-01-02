import React, { useEffect, useState } from 'react';
import { FormattedMessage, injectIntl } from 'react-intl';
import Button from '@material-ui/core/Button';
import Dialog from '@material-ui/core/Dialog';
import DialogActions from '@material-ui/core/DialogActions';
import DialogContent from '@material-ui/core/DialogContent';
import DialogContentText from '@material-ui/core/DialogContentText';
import DialogTitle from '@material-ui/core/DialogTitle';
import { resolveBoardName } from '../../../helpers';
import { onAskAboutGuestBoards } from './guestBoards';
import messages from './GuestBoards.messages';

const MAX_NAMES = 5;

// Asks before signing in removes the boards that were made on this device without signing in
function GuestBoardsDialog({ intl }) {
  const [question, setQuestion] = useState(null);

  useEffect(
    () =>
      onAskAboutGuestBoards(
        (boards) =>
          new Promise((resolve) => setQuestion({ boards, answer: resolve }))
      ),
    []
  );

  if (!question) return null;

  const answer = (isConfirmed) => {
    setQuestion(null);
    question.answer(isConfirmed);
  };
  const names = question.boards.map((board) => resolveBoardName(board, intl));

  return (
    <Dialog
      open
      onClose={() => answer(false)}
      aria-labelledby="guest-boards-title"
    >
      <DialogTitle id="guest-boards-title">
        <FormattedMessage {...messages.title} />
      </DialogTitle>
      <DialogContent>
        <DialogContentText>
          <FormattedMessage {...messages.description} />
        </DialogContentText>
        <DialogContentText component="ul">
          {names.slice(0, MAX_NAMES).map((name, index) => (
            <li key={question.boards[index].id}>{name}</li>
          ))}
          {names.length > MAX_NAMES && (
            <li>
              <FormattedMessage
                {...messages.more}
                values={{ count: names.length - MAX_NAMES }}
              />
            </li>
          )}
        </DialogContentText>
        <DialogContentText>
          <FormattedMessage {...messages.keep} />
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button color="primary" onClick={() => answer(true)}>
          <FormattedMessage {...messages.confirm} />
        </Button>
        <Button
          color="primary"
          variant="contained"
          autoFocus
          onClick={() => answer(false)}
        >
          <FormattedMessage {...messages.cancel} />
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default injectIntl(GuestBoardsDialog);
