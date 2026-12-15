import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ToolDashboard from '../../src/components/views/ToolDashboard';
import { TOOL_CATALOG } from '../../shared/catalog/toolCatalog';

describe('ToolDashboard Revamp', () => {
  it('renders Smallpdf-style headline and Popular Tools grid', () => {
    render(<ToolDashboard onSelectTool={vi.fn()} />);

    expect(screen.getByText(/We make document work simple/i)).toBeDefined();
    expect(
      screen.getByText(/All the tools you need to convert, compress, merge, and sign PDFs right in your browser/i)
    ).toBeDefined();
    expect(screen.getByRole('button', { name: /Try it Free/i })).toBeDefined();
    expect(screen.getByRole('link', { name: new RegExp(`Explore All ${TOOL_CATALOG.length} Tools`, 'i') })).toBeDefined();
    expect(screen.getByText(/Most Popular Document Tools/i)).toBeDefined();
  });

  it('does NOT render fake CA(SA) testimonials or fake dashboard cards', () => {
    render(<ToolDashboard onSelectTool={vi.fn()} />);
    expect(screen.queryByText(/Rohan Govender, CA\(SA\)/i)).toBeNull();
    expect(screen.queryByText(/Danielle van der Merwe/i)).toBeNull();
    expect(screen.queryByText(/Statement_October_Chase\.pdf/i)).toBeNull();
    expect(screen.queryByText(/Statement_September_WellsFargo\.xlsx/i)).toBeNull();
    expect(screen.queryByText(/500\+ banks recognised/i)).toBeNull();
    expect(screen.queryByText(/0 row errors in 18 months/i)).toBeNull();
  });

  it('does not render the removed FeatureShowcase section', () => {
    render(<ToolDashboard onSelectTool={vi.fn()} />);
    expect(screen.queryByText(/Assemble and organize in seconds/i)).toBeNull();
    expect(screen.queryByText(/Bank statements that actually balance/i)).toBeNull();
    expect(screen.queryByText(/Everything you need to work with PDFs/i)).toBeNull();
  });

  it('renders no pricing or upgrade offer because every tool is free', () => {
    render(<ToolDashboard onSelectTool={vi.fn()} />);
    expect(screen.queryByText(/Simple, Fair Pricing/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Upgrade to Pro/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Start Free/i })).toBeNull();
  });

  it('scrolls to the workbench without opening a file picker from Try it Free', () => {
    const scrollIntoView = vi.fn();
    const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
    const inputClick = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    try {
      render(<ToolDashboard onSelectTool={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /Try it Free/i }));
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
      expect(inputClick).not.toHaveBeenCalled();
    } finally {
      inputClick.mockRestore();
      if (originalScroll) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScroll);
      else delete (HTMLElement.prototype as any).scrollIntoView;
    }
  });

  it('sends the full tool directory to the Tools page instead of expanding on the homepage', () => {
    render(<ToolDashboard onSelectTool={vi.fn()} />);
    expect(screen.queryByLabelText('Search tools')).toBeNull();
    expect(screen.getByRole('link', { name: new RegExp(`Explore All ${TOOL_CATALOG.length} Tools`, 'i') }).getAttribute('href')).toBe('/tools.html');
  });
});
