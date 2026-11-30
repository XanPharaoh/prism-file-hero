import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { PDFDocument } from 'pdf-lib';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import ProcessingView from '../../src/components/views/ProcessingView';
import { ToolLandingView } from '../../src/components/views/ToolLandingView';
import { getToolById } from '../../src/registry/toolRegistry';
import { useAppStore } from '../../src/store/appStore';
import { clearAllCachedFiles, getCachedFile } from '../../services/fileCache';

const PASSWORD = 'unlock-correct-password';
const unlockTool = getToolById('unlock-pdf')!;

async function protectedPdf(): Promise<File> {
  const document = await PDFDocument.create();
  document.addPage([200, 200]);
  document.addPage([300, 300]);
  const bytes = await encryptPDF(
    await document.save(),
    PASSWORD,
    'unlock-owner-password',
  );
  return new File([bytes], 'protected.pdf', { type: 'application/pdf' });
}

function UnlockWorkspace({ onRun }: { onRun: (selectedPages: number) => void }) {
  const selectedTool = useAppStore((state) => state.selectedTool);
  const totalSelectedPages = useAppStore((state) => state.totalSelectedPages);
  if (selectedTool !== 'unlock-pdf') return <div>Dashboard</div>;

  return (
    <ProcessingView
      tool={unlockTool}
      onBack={() => {}}
      onSelectFiles={() => {}}
      onFilesSelected={async () => {}}
      onDownloadBlob={async () => {}}
      onRun={() => onRun(totalSelectedPages)}
      renderToolIcon={() => null}
    />
  );
}

function renderUnlockFlow(onRun: (selectedPages: number) => void = () => {}) {
  return render(
    <React.StrictMode>
      <HelmetProvider>
        <MemoryRouter initialEntries={['/tools/unlock-pdf']}>
          <Routes>
            <Route path="/tools/:toolId" element={<ToolLandingView />} />
            <Route path="/" element={<UnlockWorkspace onRun={onRun} />} />
          </Routes>
        </MemoryRouter>
      </HelmetProvider>
    </React.StrictMode>,
  );
}

async function uploadProtectedPdf(): Promise<File> {
  const file = await protectedPdf();
  fireEvent.drop(screen.getByLabelText(/Upload files for/i), {
    dataTransfer: { files: [file] },
  });
  await screen.findByLabelText(/PDF Password/i);
  await waitFor(() => expect(useAppStore.getState().batch).toHaveLength(1));
  return file;
}

beforeEach(() => {
  act(() => {
    useAppStore.getState().clearBatch();
    useAppStore.getState().clearExtractionReview();
    useAppStore.getState().setSelectedTool(null);
    useAppStore.getState().setTotalSelectedPages(0);
    useAppStore.getState().setToolOptions({ unlockPassword: '' });
    useAppStore.setState({ toasts: [], isProcessing: false });
  });
});

afterEach(() => {
  act(() => {
    useAppStore.getState().clearBatch();
    useAppStore.getState().clearExtractionReview();
    useAppStore.getState().setSelectedTool(null);
    useAppStore.getState().setTotalSelectedPages(0);
  });
  clearAllCachedFiles();
});

describe('Unlock PDF protected upload flow', () => {
  it('queues the protected upload and reaches the ProcessingView password prompt', async () => {
    const onRun = vi.fn();
    renderUnlockFlow(onRun);

    const file = await uploadProtectedPdf();

    expect(useAppStore.getState().selectedTool).toBe('unlock-pdf');
    expect(useAppStore.getState().batch[0].fileName).toBe(file.name);
    expect(useAppStore.getState().totalSelectedPages).toBe(0);
    expect(onRun).not.toHaveBeenCalled();
  });

  it('counts pages with the password before running the real unlock handler', async () => {
    let pagesAtRun: number | undefined;
    let unlocked: Blob | undefined;
    const onRun = vi.fn(async (selectedPages: number) => {
      const state = useAppStore.getState();
      pagesAtRun = selectedPages;
      const file = getCachedFile(state.batch[0].id);
      if (!file) throw new Error('Queued file is missing from the cache');
      const result = await unlockTool.handler({
        files: [file],
        options: state.toolOptions,
      });
      unlocked = result.blob ?? undefined;
    });
    renderUnlockFlow(onRun);
    await uploadProtectedPdf();

    fireEvent.change(screen.getByLabelText(/PDF Password/i), {
      target: { value: PASSWORD },
    });
    fireEvent.click(screen.getByRole('button', { name: /Start Operation/i }));

    await waitFor(() => expect(unlocked).toBeDefined());
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(pagesAtRun).toBe(2);
    const output = await PDFDocument.load(await unlocked!.arrayBuffer());
    expect(output.getPageCount()).toBe(2);
  });

  it.each([
    { scenario: 'missing', password: '', error: /needs the password for this PDF/i },
    { scenario: 'wrong', password: 'wrong-password', error: /supplied password is incorrect/i },
  ])('refuses a $scenario password before execution or charging', async ({ password, error }) => {
    const onRun = vi.fn();
    renderUnlockFlow(onRun);
    await uploadProtectedPdf();

    if (password) {
      fireEvent.change(screen.getByLabelText(/PDF Password/i), {
        target: { value: password },
      });
    }
    fireEvent.click(screen.getByRole('button', { name: /Start Operation/i }));

    expect(await screen.findByText(error)).toBeDefined();
    expect(onRun).not.toHaveBeenCalled();
    expect(useAppStore.getState().totalSelectedPages).toBe(0);
    expect(useAppStore.getState().batch[0].status).toBe('ERROR');
  });
});
