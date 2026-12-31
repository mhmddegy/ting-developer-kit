import {
  LAUNCHER_STYLES,
  PART_GROUPS,
  STUDIO_LIMITS,
  type PartsRecipe,
  type BreakpointId,
  type DimensionValue,
  type RectBox,
  type StudioAssetItem,
  type StudioComponentDef,
  type StudioInteraction,
  type StudioNavMenu,
  type StudioNode,
  type StudioNodeLayout,
  type StudioNodeStyle,
  type StudioOperation,
  type StudioPage,
  type StudioPageNodeOverride,
  type StudioProjectMetadata,
  type StudioWidgetManifestRef,
} from './schemas.ts';

/**
 * Fluent builder for transactional `/api/v1/studio/projects/{project}/operations` batches.
 */
export class OperationBatchBuilder {
  private readonly ops: StudioOperation[] = [];

  get length(): number {
    return this.ops.length;
  }

  clear(): this {
    this.ops.length = 0;
    return this;
  }

  private push(op: StudioOperation): this {
    if (this.ops.length >= STUDIO_LIMITS.maxOpsPerBatch) {
      throw new Error(`Operation batch cannot exceed ${STUDIO_LIMITS.maxOpsPerBatch} operations.`);
    }
    this.ops.push(op);
    return this;
  }

  /** Assemble the chosen editable layers on a blank draft. */
  buildFromParts(parts: PartsRecipe): this {
    const entries = Object.entries(parts);
    if (!entries.length || entries.some(([group, style]) =>
      !(PART_GROUPS as readonly string[]).includes(group) || !LAUNCHER_STYLES.includes(style))) {
      throw new Error('Choose one or more valid launcher parts.');
    }
    return this.push({ type: 'buildFromParts', parts: { ...parts } });
  }

  addNode(node: StudioNode, options?: { parentId?: string | null; index?: number }): this {
    return this.push({
      type: 'addNode',
      node,
      ...(options?.parentId !== undefined ? { parentId: options.parentId } : {}),
      ...(options?.index !== undefined ? { index: options.index } : {}),
    });
  }

  updateNode(
    nodeId: string,
    patch: Extract<StudioOperation, { type: 'updateNode' }>['patch'],
  ): this {
    return this.push({ type: 'updateNode', nodeId, patch });
  }

  moveNode(
    nodeId: string,
    position: { x?: number; y?: number; dx?: number; dy?: number; zIndex?: number },
  ): this {
    return this.push({ type: 'moveNode', nodeId, ...position });
  }

  resizeNode(
    nodeId: string,
    size: { w?: DimensionValue; h?: DimensionValue; x?: number; y?: number },
  ): this {
    return this.push({ type: 'resizeNode', nodeId, ...size });
  }

  reparentNode(
    nodeId: string,
    newParentId: string,
    options?: {
      index?: number;
      oldParentRect?: RectBox;
      newParentRect?: RectBox;
      layoutOverride?: StudioNodeLayout;
      preservePageScope?: boolean;
    },
  ): this {
    return this.push({
      type: 'reparentNode',
      nodeId,
      newParentId,
      ...(options ?? {}),
    });
  }

  reorderChildren(parentId: string, childIds: string[]): this {
    return this.push({ type: 'reorderChildren', parentId, childIds });
  }

  deleteNode(nodeId: string): this {
    return this.push({ type: 'deleteNode', nodeId });
  }

  duplicateNodes(
    nodeIds: string[],
    options?: { offsetX?: number; offsetY?: number; idPrefix?: string },
  ): this {
    return this.push({ type: 'duplicateNodes', nodeIds, ...(options ?? {}) });
  }

  setNodeStyle(nodeId: string, style: Partial<StudioNodeStyle>, options?: { replace?: boolean }): this {
    return this.push({
      type: 'setNodeStyle',
      nodeId,
      style,
      ...(options?.replace !== undefined ? { replace: options.replace } : {}),
    });
  }

  setNodeProps(
    nodeId: string,
    props: Record<string, unknown>,
    options?: { replace?: boolean; unsetKeys?: string[] },
  ): this {
    return this.push({
      type: 'setNodeProps',
      nodeId,
      props,
      ...(options?.replace !== undefined ? { replace: options.replace } : {}),
      ...(options?.unsetKeys ? { unsetKeys: options.unsetKeys } : {}),
    });
  }

  setNodeLayout(nodeId: string, layout: Partial<StudioNodeLayout>, options?: { replace?: boolean }): this {
    return this.push({
      type: 'setNodeLayout',
      nodeId,
      layout,
      ...(options?.replace !== undefined ? { replace: options.replace } : {}),
    });
  }

  setNodeInteractions(nodeId: string, interactions: StudioInteraction[]): this {
    return this.push({ type: 'setNodeInteractions', nodeId, interactions });
  }

  setNodeVisibility(
    nodeId: string,
    visibility: Partial<NonNullable<StudioNode['visibility']>>,
  ): this {
    return this.push({ type: 'setNodeVisibility', nodeId, visibility });
  }

  /**
   * Sets a design token by dot-path (`setToken('colors.accent', '#2DD4BF')`)
   * or by category + key (`setToken('colors', 'accent', '#2DD4BF')`).
   */
  setToken(path: string, value: unknown): this;
  setToken(category: string, key: string, value: unknown): this;
  setToken(categoryOrPath: string, keyOrValue: unknown, maybeValue?: unknown): this {
    if (arguments.length >= 3 && typeof keyOrValue === 'string') {
      return this.push({
        type: 'setToken',
        path: `${categoryOrPath}.${keyOrValue}`,
        value: maybeValue,
      });
    }
    return this.push({
      type: 'setToken',
      path: categoryOrPath,
      value: keyOrValue,
    });
  }

  upsertAsset(asset: StudioAssetItem): this {
    return this.push({ type: 'upsertAsset', asset });
  }

  deleteAsset(assetId: string, options?: { cascade?: boolean }): this {
    return this.push({
      type: 'deleteAsset',
      assetId,
      ...(options?.cascade !== undefined ? { cascade: options.cascade } : {}),
    });
  }

  setGlobalCss(css: string): this {
    return this.push({ type: 'setGlobalCss', css });
  }

  setComponentCss(componentId: string, css: string): this {
    return this.push({ type: 'setComponentCss', componentId, css });
  }

  setNodeCss(nodeId: string, css: string): this {
    return this.push({ type: 'setNodeCss', nodeId, css });
  }

  upsertComponent(component: StudioComponentDef): this {
    return this.push({ type: 'upsertComponent', component });
  }

  deleteComponent(componentId: string): this {
    return this.push({ type: 'deleteComponent', componentId });
  }

  instantiateComponent(
    componentId: string,
    parentId: string,
    options?: {
      nodeId?: string;
      name?: string;
      variantId?: string;
      propOverrides?: Record<string, unknown>;
      slotOverrides?: Record<string, string[]>;
      layout?: Partial<StudioNodeLayout>;
      style?: Partial<StudioNodeStyle>;
      index?: number;
    },
  ): this {
    return this.push({
      type: 'instantiateComponent',
      componentId,
      parentId,
      ...(options ?? {}),
    });
  }

  detachInstance(nodeId: string, options?: { idPrefix?: string }): this {
    return this.push({ type: 'detachInstance', nodeId, ...(options ?? {}) });
  }

  upsertWidget(widget: StudioWidgetManifestRef): this {
    return this.push({ type: 'upsertWidget', widget });
  }

  deleteWidget(widgetId: string): this {
    return this.push({ type: 'deleteWidget', widgetId });
  }

  upsertPage(page: StudioPage, rootNode?: StudioNode): this {
    return this.push({
      type: 'upsertPage',
      page,
      ...(rootNode ? { rootNode } : {}),
    });
  }

  deletePage(pageId: string): this {
    return this.push({ type: 'deletePage', pageId });
  }

  setResponsiveOverride(
    pageId: string,
    breakpoint: Exclude<BreakpointId, 'default'>,
    nodeId: string,
    override: StudioPageNodeOverride | null,
  ): this {
    return this.push({ type: 'setResponsiveOverride', pageId, breakpoint, nodeId, override });
  }

  upsertNavMenu(menu: StudioNavMenu): this {
    return this.push({ type: 'upsertNavMenu', menu });
  }

  deleteNavMenu(menuId: string): this {
    return this.push({ type: 'deleteNavMenu', menuId });
  }

  updateMetadata(patch: Partial<Omit<StudioProjectMetadata, 'id' | 'createdAt' | 'updatedAt'>>): this {
    return this.push({ type: 'updateMetadata', patch });
  }

  build(): StudioOperation[] {
    return this.ops.map((op) => ({ ...op }));
  }
}
