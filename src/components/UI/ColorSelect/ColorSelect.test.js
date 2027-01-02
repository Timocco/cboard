import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import ColorSelect from './ColorSelect';

function renderColorSelect(props) {
  render(
    <IntlProvider locale="en">
      <ColorSelect
        selectedColor="#f94c58"
        defaultColor="#f94c58"
        onChange={rs.fn()}
        {...props}
      />
    </IntlProvider>
  );
}

describe('ColorSelect', () => {
  it('checks the selected color', () => {
    renderColorSelect({ selectedColor: '#ffea6a' });

    expect(screen.getByDisplayValue('#ffea6a')).toBeChecked();
    expect(screen.getByDisplayValue('#f94c58')).not.toBeChecked();
  });

  it('fills each swatch with its color', () => {
    renderColorSelect();

    // The swatch is a decorative SVG next to its radio input.
    ['#ffea6a', '#76ce82'].forEach((color) => {
      const swatch = screen
        .getByDisplayValue(color)
        .parentElement.querySelector('circle');
      expect(swatch).toHaveAttribute('fill', color);
    });
  });

  it('calls onChange with the color the user picks', async () => {
    const user = userEvent.setup();
    const onChange = rs.fn();
    renderColorSelect({ onChange });

    await user.click(screen.getByDisplayValue('#76ce82'));

    expect(onChange).toHaveBeenCalledWith({ target: { value: '#76ce82' } });
  });

  it('resets to the default color when the selection is cleared', async () => {
    const user = userEvent.setup();
    const onChange = rs.fn();
    renderColorSelect({ selectedColor: '#ffea6a', onChange });

    await user.click(screen.getByRole('button', { name: 'Clear selection' }));

    expect(onChange).toHaveBeenCalledWith({ target: { value: '#f94c58' } });
  });

  it('hides the clear button while the default color is selected', () => {
    renderColorSelect();

    expect(
      screen.queryByRole('button', { name: 'Clear selection' })
    ).not.toBeInTheDocument();
  });
});
