import { describe, it, expect } from 'vitest';
import { TOOL_REGISTRY, getToolById, getToolsByCategory } from '../src/registry/toolRegistry';
import type { ToolID, ToolCategory } from '../src/types';
import { TOOL_COSTS, isAiTool } from '../services/usageConfig';

describe('Tool Registry', () => {
  it('should have all 33 tools registered', () => {
    expect(TOOL_REGISTRY.length).toBe(33);
  });

  it('keeps usage configuration limited to registered UI tools', () => {
    expect(Object.keys(TOOL_COSTS).sort()).toEqual(
      TOOL_REGISTRY.map((tool) => tool.id).sort(),
    );
  });

  it('meters bank statement extraction as a local tool that spends no cloud page', () => {
    expect(getToolById('bank-statement-to-xlsx')).toMatchObject({
      id: 'bank-statement-to-xlsx',
      name: 'Bank Statement Extraction',
    });
    expect(isAiTool('bank-statement-to-xlsx')).toBe(false);
    expect(TOOL_COSTS['bank-statement-to-xlsx']).toMatchObject({
      category: 'free',
      featureType: 'local',
      processing: 'local',
      aiPagesPerPage: 0,
    });
  });

  it('should have unique tool IDs', () => {
    const ids = TOOL_REGISTRY.map(t => t.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(TOOL_REGISTRY.length);
  });

  it('every tool should have a valid handler function', () => {
    for (const tool of TOOL_REGISTRY) {
      expect(tool.handler).toBeDefined();
      expect(typeof tool.handler).toBe('function');
    }
  });

  it('every tool should have required fields', () => {
    for (const tool of TOOL_REGISTRY) {
      expect(tool.id).toBeDefined();
      expect(tool.category).toBeDefined();
      expect(tool.name).toBeDefined();
      expect(tool.description).toBeDefined();
      expect(tool.icon).toBeDefined();
      expect(tool.color).toBeDefined();
      expect(typeof tool.requiresAuth).toBe('boolean');
      expect(Array.isArray(tool.allowedFileTypes)).toBe(true);
      expect(typeof tool.maxFiles).toBe('number');
      expect(typeof tool.supportsBatchProcessing).toBe('boolean');
    }
  });

  it('every tool should have valid allowedFileTypes', () => {
    for (const tool of TOOL_REGISTRY) {
      expect(tool.allowedFileTypes.length).toBeGreaterThan(0);
      for (const fileType of tool.allowedFileTypes) {
        expect(typeof fileType).toBe('string');
        expect(fileType.length).toBeGreaterThan(0);
      }
    }
  });

  it('getToolById should return correct tool', () => {
    const mergeTool = getToolById('merge');
    expect(mergeTool).toBeDefined();
    expect(mergeTool?.id).toBe('merge');
    expect(mergeTool?.name).toBe('Merge PDF');
    expect(mergeTool?.category).toBe('Organize');
  });

  it('getToolById should return undefined for invalid ID', () => {
    const result = getToolById('invalid-tool' as ToolID);
    expect(result).toBeUndefined();
  });

  it('getToolsByCategory should filter correctly', () => {
    const organizeTools = getToolsByCategory('Organize');
    expect(organizeTools.length).toBeGreaterThan(0);
    for (const tool of organizeTools) {
      expect(tool.category).toBe('Organize');
    }
  });

  it('getToolsByCategory with "All" should return all tools', () => {
    const allTools = getToolsByCategory('All');
    expect(allTools.length).toBe(TOOL_REGISTRY.length);
  });

  it('no tool gates its own use behind an account', () => {
    expect(TOOL_REGISTRY.filter((tool) => tool.requiresAuth).map((t) => t.id)).toEqual([]);
  });

  it('should have tools in each category', () => {
    const categories: ToolCategory[] = ['Organize', 'Optimize', 'Convert', 'Security'];
    for (const category of categories) {
      const tools = getToolsByCategory(category);
      expect(tools.length).toBeGreaterThan(0);
    }
  });

  it('handlers should use dynamic imports for code splitting', () => {
    // Verify the handler function toString contains dynamic import usage
    for (const tool of TOOL_REGISTRY) {
      const handlerStr = tool.handler.toString();
      expect(handlerStr).toContain('import');
    }
  });

  it('allowedFileTypes should be consistent with tool purpose', () => {
    const pdfTools = ['merge', 'split', 'compress', 'pdf-to-docx', 'pdf-to-excel', 'pdf-to-jpg',
      'protect', 'redact', 'watermark', 'ocr', 'rotate', 'bank-statement-to-xlsx'];
    const imageTool = 'jpg-to-pdf';

    for (const toolId of pdfTools) {
      const tool = getToolById(toolId as ToolID);
      expect(tool?.allowedFileTypes).toContain('application/pdf');
    }

    const jpgTool = getToolById(imageTool as ToolID);
    expect(jpgTool?.allowedFileTypes).toContain('image/jpeg');
    expect(jpgTool?.allowedFileTypes).toContain('image/png');
  });
});
