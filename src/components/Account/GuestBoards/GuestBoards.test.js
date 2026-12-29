import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { DEFAULT_BOARDS } from '../../../helpers';
import GuestBoardsDialog from './GuestBoardsDialog';
import { confirmLosingGuestBoards, getGuestBoards } from './guestBoards';

const [home] = DEFAULT_BOARDS.advanced;
const mine = { id: 'abc1234', name: 'My day', tiles: [] };
const state = (boards, userData = {}) => ({
  app: { userData },
  board: { boards }
});

describe('getGuestBoards', () => {
  it('finds what was made or changed without signing in', () => {
    const changed = { ...home, lastEdited: '2026-01-01T00:00:00Z' };
    const defaults = [...DEFAULT_BOARDS.advanced, ...DEFAULT_BOARDS.picSeePal];
    expect(getGuestBoards(state(defaults))).toEqual([]);
    expect(getGuestBoards(state([changed, mine]))).toEqual([changed, mine]);
  });

  it('leaves the boards of a signed-in user alone', () => {
    expect(getGuestBoards(state([mine], { id: 'u1' }))).toEqual([]);
  });
});

describe('confirmLosingGuestBoards', () => {
  const renderDialog = () =>
    render(
      <IntlProvider locale="en">
        <GuestBoardsDialog />
      </IntlProvider>
    );

  it('asks nothing when nothing gets lost', async () => {
    renderDialog();
    await confirmLosingGuestBoards(state(DEFAULT_BOARDS.advanced));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('names the boards, and goes on when the user agrees', async () => {
    renderDialog();
    const result = confirmLosingGuestBoards(state([mine]));
    expect(await screen.findByText('My day')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Remove and sign in'));
    await expect(result).resolves.toBeUndefined();
    await waitFor(() =>
      expect(screen.queryByText('My day')).not.toBeInTheDocument()
    );
  });

  it('rejects when the user cancels', async () => {
    renderDialog();
    const result = confirmLosingGuestBoards(state([mine]));
    fireEvent.click(await screen.findByText('Cancel'));
    await expect(result).rejects.toMatchObject({ code: 'sign_in_cancelled' });
  });
});
