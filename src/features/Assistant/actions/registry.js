import { menuItems, isMenuItemVisible } from '../../../common/config/menuConfig';
import { setDraft } from '../../../store/slices/aiDraftSlice';

// Executes UI actions sent by the AI service. Only types listed here run; anything else is
// reported as unsupported. The backend still checks the user's token on every real API call.
export const ACTION_VERSION = 1;

const PERIODS = ['today', 'week', 'month', 'year', 'all'];
const MAX_LINES = 30;

// Screens the assistant may open: the sidebar's own entries, with the same role rules.
const screenFor = (path) => menuItems.find((item) => !item.isParent && item.path === path);

const isText = (value, max = 200) => typeof value === 'string' && value.length > 0 && value.length <= max;
const isOptionalText = (value) => value == null || isText(value);

const KIND_PATH = { receipt: '/goodreceipt', issue: '/goodissue' };

// Opens a screen the user may see; returns 'done' | 'denied' | 'unsupported'.
function open(path, query, { navigate, roles }) {
    const screen = screenFor(path);
    if (!screen) {
        return 'unsupported';
    }
    if (!isMenuItemVisible(screen, roles)) {
        return 'denied';
    }
    navigate(query ? `${screen.path}?${query}` : screen.path);
    return 'done';
}

const validLine = (line) =>
    line && isText(line.materialId, 100) && isText(line.materialName)
    && Number.isFinite(line.quantity) && line.quantity > 0 && isOptionalText(line.lotNumber);

const executors = {
    navigate: ({ params }, context) =>
        (typeof params?.path === 'string' ? open(params.path, '', context) : 'unsupported'),

    apply_filter: ({ params }, context) => {
        const path = KIND_PATH[params?.kind];
        const validPeriod = params?.period == null || PERIODS.includes(params.period);
        if (!path || !validPeriod || !isOptionalText(params.warehouseName) || !isOptionalText(params.lotNumber)) {
            return 'unsupported';
        }
        // The manage tab is for Manager and Admin only
        if (!context.roles.some((role) => role === 'Manager' || role === 'Admin')) {
            return 'denied';
        }
        const query = new URLSearchParams({ tab: 'manage' });
        if (params.warehouseName) query.set('warehouse', params.warehouseName);
        if (params.period) query.set('period', params.period);
        if (params.lotNumber) query.set('lot', params.lotNumber);
        return open(path, query.toString(), context);
    },

    prefill: (kind) => ({ params }, context) => {
        const path = KIND_PATH[kind];
        const valid = params?.kind === kind && isText(params.warehouseId, 100)
            && isOptionalText(params.partnerId) && Array.isArray(params.lines)
            && params.lines.length > 0 && params.lines.length <= MAX_LINES && params.lines.every(validLine);
        if (!valid) {
            return 'unsupported';
        }
        const result = open(path, 'tab=create', context);
        if (result === 'done') {
            // The create form picks the draft up once its warehouse and partner lists have loaded
            context.dispatch(setDraft({
                kind,
                warehouseId: params.warehouseId,
                partnerId: params.partnerId || null,
                lines: params.lines.map(({ materialId, materialName, quantity, lotNumber }) => (
                    { materialId, materialName, quantity, lotNumber: lotNumber || '' }
                )),
            }));
        }
        return result;
    },
};

const registry = {
    navigate: executors.navigate,
    apply_filter: executors.apply_filter,
    prefill_receipt: executors.prefill('receipt'),
    prefill_issue: executors.prefill('issue'),
};

// Returns 'done' | 'denied' | 'unsupported'.
export function runUiAction(action, context) {
    const executor = action?.version === ACTION_VERSION ? registry[action.type] : undefined;
    return executor ? executor(action, context) : 'unsupported';
}
