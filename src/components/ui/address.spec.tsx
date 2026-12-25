import { render, screen } from '@testing-library/react';
import { Address } from './address';

describe('Address', () => {
  it('links G… account addresses to /account/', () => {
    const value = 'GABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    render(<Address value={value} />);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute(
      'href',
      `https://stellar.expert/explorer/public/account/${value}`,
    );
  });

  it('links C… contract addresses to /contract/', () => {
    const value = 'CABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    render(<Address value={value} />);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute(
      'href',
      `https://stellar.expert/explorer/public/contract/${value}`,
    );
  });

  it('honors the chars prop for truncation', () => {
    const value = 'GABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    render(<Address value={value} chars={6} />);
    expect(screen.getByRole('link')).toHaveTextContent(
      `${value.slice(0, 6)}…${value.slice(-6)}`,
    );
  });
});
