import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ChallengeDetailModal } from '../components/landing/LandingModals';
import { AuthProvider } from '../context/AuthContext';
import { ALL_PROBLEMS, EVAL_CRITERIA } from '../data/problems';
import { LandingPage } from '../pages/LandingPage';

function renderLanding() {
  return render(
    <AuthProvider>
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Landing Page Visual & Functional Parity', () => {
  it('renders all 22 problem statements and supports domain filtering & search', async () => {
    await act(async () => { renderLanding(); });

    expect(ALL_PROBLEMS).toHaveLength(22);
    expect(screen.getByText(/All 22 industry problem statements/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Full Brief/i })).toHaveLength(22);

    // Filter to Civil (3 statements)
    const civilBtn = screen.getByRole('button', { name: /^Civil/i });
    fireEvent.click(civilBtn);
    expect(screen.getAllByRole('button', { name: /Full Brief/i })).toHaveLength(3);

    // Search within Civil
    const searchInput = screen.getByPlaceholderText(/Search 22 challenges/i);
    fireEvent.change(searchInput, { target: { value: 'Water Loss' } });
    expect(screen.getAllByRole('button', { name: /Full Brief/i })).toHaveLength(1);
    expect(screen.getByText(/Reducing Water Loss and Improving Water-Use Visibility/i)).toBeInTheDocument();
  });

  it('has evaluation criteria weights totaling 100% and renders Starter Kit download links', async () => {
    await act(async () => { renderLanding(); });

    const totalWeight = EVAL_CRITERIA.reduce((sum, item) => sum + item.weight, 0);
    expect(totalWeight).toBe(100);
    expect(screen.getByText(/Your Road to 100/i)).toBeInTheDocument();
    expect(screen.getByText(/Your Presentation Starter Kit/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Download DOCX/i })).toHaveAttribute(
      'href',
      '/resources/TECHSPRINT_2027_Idea_Submission_Template.docx'
    );
    expect(screen.getByRole('link', { name: /Download PPT/i })).toHaveAttribute(
      'href',
      '/resources/PPT.pptx'
    );
    expect(screen.getByText(/collected separately through a G-Form/i)).toBeInTheDocument();
  });

  it('does not render suggested tech stack in challenge details modal', () => {
    render(
      <ChallengeDetailModal
        problem={{ ...ALL_PROBLEMS[18], mix: 'Suggested stack: Python, RAG (non-compulsory)' }}
        onClose={() => {}}
      />
    );
    expect(screen.queryByText(/Suggested stack/i)).not.toBeInTheDocument();
  });
});
