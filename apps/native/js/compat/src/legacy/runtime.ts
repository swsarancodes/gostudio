/** The reference's own pure engines, installed in its dependency order. They
 * read and write `GS.proj` exactly as they do in Electron; the realm's write
 * barrier and native capabilities below them are the only difference.
 */
import type { Data } from "../types";
import { install as installUtil } from "../frozen/reference/legacy/core/pure-util";
import { install as installUiState } from "../frozen/reference/legacy/core/ui-state";
import { install as installEasing } from "../frozen/reference/legacy/core/easing";
import { install as installSelection } from "../frozen/reference/legacy/core/selection";
import { install as installAnim } from "../frozen/reference/legacy/core/anim";
import { installLayerGroups } from "../frozen/reference/legacy/core/layer-groups";
import { installProjectIndex } from "../frozen/reference/legacy/core/project-index";
import {
  installMediaTiming,
  selectLayers,
} from "../frozen/reference/legacy/core/pure-model";

export function installLegacyRuntime(GS: Data): void {
  const nativeTouch = GS.touch;
  installUtil(GS);
  installUiState(GS);
  installEasing(GS);
  installProjectIndex(GS);
  GS.selectLayers = (ids: unknown, add = false) => selectLayers(GS, ids, add);
  GS.selLayers = () => GS.ProjectIndex.selectedLayers(GS.sel.layers);
  GS.firstSel = () => GS.selLayers()[0] || null;
  installSelection(GS);
  installAnim(GS);
  installLayerGroups(GS);
  installMediaTiming(GS);
  const touch = GS.touch;
  GS.touch = () => {
    touch();
    nativeTouch();
  };
}
