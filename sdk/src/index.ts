import {
  createTingStudioTransport,
  isApprovalRequiredError,
  redactSecrets,
  resolveApiOrigin,
  TingStudioError,
  type TingStudioClientOptions,
  type TingStudioErrorDetails,
} from './client.ts';
import { OperationBatchBuilder } from './batch-builder.ts';
import { createStudioNamespaces, type TingStudioNamespaces } from './namespaces.ts';

export type TingStudioClient = TingStudioNamespaces & {
  readonly origin: string;
};

/**
 * Creates a typed, zero-dependency Ting Studio API client targeting `/api/v1/studio/*`.
 */
export function createTingStudioClient(options: TingStudioClientOptions = {}): TingStudioClient {
  const transport = createTingStudioTransport(options);
  const namespaces = createStudioNamespaces(transport);
  return {
    origin: transport.origin,
    ...namespaces,
  };
}

export {
  OperationBatchBuilder,
  TingStudioError,
  isApprovalRequiredError,
  redactSecrets,
  resolveApiOrigin,
};

export type { TingStudioClientOptions, TingStudioErrorDetails, TingStudioNamespaces };
export type { ProjectGetResult, ProjectGetParams, ApplyOperationsInput, ApplyOperationsResult } from './namespaces.ts';

export {
  APPROVAL_GATED_ACTIONS,
  CONTAINER_NODE_KINDS,
  LAUNCHER_STYLES,
  PACKAGE_SCHEMA_VERSION,
  PART_GROUPS,
  STUDIO_LIMITS,
  STUDIO_NODE_KINDS,
  STUDIO_SCHEMA_VERSION,
  STUDIO_SCOPES,
  SUPPORTED_LOCALES,
  SUPPORTED_PLATFORMS,
  WIDGET_CAPABILITIES,
  WIDGET_SCHEMA_VERSION,
  isSafeHttpsUrl,
  isSafeLaunchArgs,
  isSupportedLocale,
  isValidStudioScope,
  validateStudioProjectOffline,
  validateWidgetManifestOffline,
  type ApprovalGatedAction,
  type BreakpointId,
  type DimensionValue,
  type LauncherStyle,
  type PartGroup,
  type PartsRecipe,
  type StudioAiSession,
  type StudioApprovalRequest,
  type StudioAssetItem,
  type StudioComponentDef,
  type StudioDiagnostic,
  type StudioInteraction,
  type StudioNavItem,
  type StudioNavMenu,
  type StudioNode,
  type StudioNodeKind,
  type StudioNodeLayout,
  type StudioNodeStyle,
  type StudioOperation,
  type StudioPage,
  type StudioPreviewGrant,
  type StudioProjectMetadata,
  type StudioProjectV1,
  type StudioScope,
  type StudioValidationResult,
  type StudioWidgetManifestRef,
  type SupportedLocale,
  type SupportedPlatform,
  type TingWidgetInlineBundle,
  type TingWidgetManifestV1,
  type WidgetCapability,
  type WidgetConfigFieldSchema,
  type WidgetValidationResult,
} from './schemas.ts';
