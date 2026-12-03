import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import PopularToolsGrid from '../../src/components/home/PopularToolsGrid';
import { TOOL_REGISTRY } from '../../src/registry/toolRegistry';

describe('PopularToolsGrid', () => {
  it('renders all 6 top tools with descriptions', () => {
    const onSelect = vi.fn();
    render(<PopularToolsGrid onSelectTool={onSelect} onToggleAllTools={vi.fn()} />);

    expect(screen.getByText('PDF to Word')).toBeDefined();
    expect(screen.getByText('Merge PDF')).toBeDefined();
    expect(screen.getByText('Compress PDF')).toBeDefined();
    expect(screen.getByText('Sign & Redact')).toBeDefined();
    expect(screen.getByText('Bank Statement Extraction')).toBeDefined();
    expect(screen.getByText('PDF to Excel')).toBeDefined();
  });

  it('triggers tool selection on card click', () => {
    const onSelect = vi.fn();
    render(<PopularToolsGrid onSelectTool={onSelect} onToggleAllTools={vi.fn()} />);

    fireEvent.click(screen.getByText('Merge PDF'));
    expect(onSelect).toHaveBeenCalledWith('merge');
  });

  it('triggers onToggleAllTools on directory button click', () => {
    const onToggle = vi.fn();
    render(<PopularToolsGrid onSelectTool={vi.fn()} onToggleAllTools={onToggle} />);

    const btn = screen.getByRole('button', { name: new RegExp(`See All ${TOOL_REGISTRY.length} PDF Tools`, 'i') });
    fireEvent.click(btn);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('keeps the full tool directory out of the homepage', () => {
    render(<PopularToolsGrid onSelectTool={vi.fn()} onToggleAllTools={vi.fn()} />);

    expect(screen.queryByLabelText('Search tools')).toBeNull();
    expect(screen.getByRole('button', { name: new RegExp(`See All ${TOOL_REGISTRY.length} PDF Tools`, 'i') })).toBeDefined();
  });

  it('renders no paid badge and still selects the bank statement tool', () => {
    const onSelect = vi.fn();
    render(<PopularToolsGrid onSelectTool={onSelect} onToggleAllTools={vi.fn()} />);

    for (const paid of ['Pro', 'Upgrade', 'Pricing']) {
      expect(screen.queryByText(paid), `found "${paid}"`).toBeNull();
    }
    fireEvent.click(screen.getByText('Bank Statement Extraction'));
    expect(onSelect).toHaveBeenCalledWith('bank-statement-to-xlsx');
  });
});
