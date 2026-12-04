// @ts-nocheck: verbatim reference source (scripts/freeze-reference.ts)
import type {
  InspectorService,
  ServicesRegistry,
  ShaderHooks,
  TimelineService,
  ToolService,
  ViewerService,
} from '../../kernel/services';
import type { PMRegistry } from '../registry';

export function timelineService(GS: PMRegistry): TimelineService | null {
  return (GS.Kernel?.services as ServicesRegistry | undefined)?.get<TimelineService>('timeline') ?? null;
}

export function viewerService(GS: PMRegistry): ViewerService | null {
  return (GS.Kernel?.services as ServicesRegistry | undefined)?.get<ViewerService>('viewer') ?? null;
}

export function inspectorService(GS: PMRegistry): InspectorService | null {
  return (GS.Kernel?.services as ServicesRegistry | undefined)?.get<InspectorService>('inspector') ?? null;
}

export function toolService(GS: PMRegistry): ToolService | null {
  return (GS.Kernel?.services as ServicesRegistry | undefined)?.get<ToolService>('tool') ?? null;
}

export function shaderHooks(GS: PMRegistry): ShaderHooks | null {
  return (GS.Kernel?.services as ServicesRegistry | undefined)?.get<ShaderHooks>('shaderHooks') ?? null;
}
