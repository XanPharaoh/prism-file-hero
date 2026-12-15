import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import FeatureShowcase from '../../src/components/home/FeatureShowcase';

describe('FeatureShowcase', () => {
  it('renders all three showcase headlines', () => {
    render(<FeatureShowcase onSelectTool={vi.fn()} />);
    expect(screen.getByText(/Assemble and organize in seconds/i)).toBeDefined();
    expect(screen.getByText(/Bank statements that actually balance/i)).toBeDefined();
    expect(screen.getByText(/Fast, private, and in-browser/i)).toBeDefined();
  });

  it('triggers onSelectTool with "merge" when clicking "Merge a PDF now"', () => {
    const onSelect = vi.fn();
    render(<FeatureShowcase onSelectTool={onSelect} />);

    const mergeBtn = screen.getByRole('button', { name: /Merge a PDF now/i });
    fireEvent.click(mergeBtn);
    expect(onSelect).toHaveBeenCalledWith('merge');
  });

  it('triggers onSelectTool with "pdf-to-excel" when clicking "Try statement converter"', () => {
    const onSelect = vi.fn();
    render(<FeatureShowcase onSelectTool={onSelect} />);

    const convertBtn = screen.getByRole('button', { name: /Try statement converter/i });
    fireEvent.click(convertBtn);
    expect(onSelect).toHaveBeenCalledWith('pdf-to-excel');
  });
});
