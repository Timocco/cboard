import { defineMessages } from 'react-intl';

export default defineMessages({
  title: {
    id: 'cboard.components.GuestBoards.title',
    defaultMessage: 'Boards on this device will be removed'
  },
  description: {
    id: 'cboard.components.GuestBoards.description',
    defaultMessage:
      'These boards were made or changed on this device without signing in. If you sign in, they are removed from this device and are not added to your account:'
  },
  keep: {
    id: 'cboard.components.GuestBoards.keep',
    defaultMessage:
      'To keep them, cancel and save them with Settings > Export. After signing in, add them with Settings > Import.'
  },
  more: {
    id: 'cboard.components.GuestBoards.more',
    defaultMessage: 'and {count} more'
  },
  cancel: {
    id: 'cboard.components.GuestBoards.cancel',
    defaultMessage: 'Cancel'
  },
  confirm: {
    id: 'cboard.components.GuestBoards.confirm',
    defaultMessage: 'Remove and sign in'
  }
});
