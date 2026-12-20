import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToastProvider, useToast } from '../context/ToastContext';

function ToastProbe() {
  const { showSuccess, showError } = useToast();
  return (
    <div>
      <button
        type="button"
        onClick={() => showSuccess('Invitation Sent!', 'Sent to 24BCS161.')}
      >
        Trigger Success
      </button>
      <button
        type="button"
        onClick={() =>
          showError('Invitation Failed', 'This student already has a pending invitation from your team.')
        }
      >
        Trigger Error
      </button>
    </div>
  );
}

describe('ToastProvider', () => {
  it('renders light-theme success and error toasts with action buttons and dismisses cleanly', () => {
    render(
      <ToastProvider>
        <ToastProbe />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Success' }));
    expect(screen.getByText('Invitation Sent!')).toBeInTheDocument();
    expect(screen.getByText('Sent to 24BCS161.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Got it!' }));
    expect(screen.queryByText('Invitation Sent!')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Error' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Invitation Failed');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This student already has a pending invitation from your team.'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Invitation Failed')).not.toBeInTheDocument();
  });
});
