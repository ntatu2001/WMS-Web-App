import { menuItems, isMenuItemVisible } from '../../../common/config/menuConfig';
import { setDraft } from '../../../store/slices/aiDraftSlice';
import receiptLotApi from '../../../api/receiptLotApi';
import issueLotApi from '../../../api/issueLotApi';
import { getApiErrorMessage } from '../../../api/apiError';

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

// Actions that change data. They never run on arrival: runUiAction only validates them and
// returns 'pending', and the chat shows a card. Nothing here trusts the server's
// requiresConfirmation flag, because these types always need a click.
const LOT_STATUSES = ['Done', 'InProgress', 'HoldOn', 'Cancelled'];

const writers = {
    update_lot_status: {
        valid: (params) => ['receipt', 'issue'].includes(params?.kind)
            && isText(params.orderId, 100) && isText(params.lotNumber, 100) && isText(params.lotId, 100)
            && isText(params.from, 30) && LOT_STATUSES.includes(params.status),
        // Manager and Admin only, like the status control on the manage screens
        canRun: (roles) => roles.some((role) => role === 'Manager' || role === 'Admin'),
        run: async ({ params }) => {
            const accepted = params.kind === 'receipt'
                ? await receiptLotApi.updateReceiptLotStatus({ receiptLotId: params.lotId, receiptLotStatus: params.status })
                : await issueLotApi.updateIssueLotStatus({ issueLotId: params.lotId, issueLotStatus: params.status });
            // The backend answers false when the business rules refuse the change
            if (accepted === false) {
                throw new Error('rejected');
            }
        },
    },
};

const registry = {
    navigate: executors.navigate,
    apply_filter: executors.apply_filter,
    prefill_receipt: executors.prefill('receipt'),
    prefill_issue: executors.prefill('issue'),
};

// Returns 'done' | 'pending' (needs the user's confirmation) | 'denied' | 'unsupported'.
export function runUiAction(action, context) {
    const writer = action?.version === ACTION_VERSION ? writers[action.type] : undefined;
    if (writer) {
        if (!writer.valid(action.params)) {
            return 'unsupported';
        }
        return writer.canRun(context.roles) ? 'pending' : 'denied';
    }
    const executor = action?.version === ACTION_VERSION ? registry[action.type] : undefined;
    return executor ? executor(action, context) : 'unsupported';
}

// Runs a confirmed write action with the user's own session. Resolves to
// { status: 'succeeded' | 'failed', detail }; the backend re-checks the user's role.
export async function confirmUiAction(action, context) {
    const writer = writers[action?.type];
    if (!writer || !writer.valid(action.params) || !writer.canRun(context.roles)) {
        return { status: 'failed', detail: 'not allowed' };
    }
    try {
        await writer.run(action);
        return { status: 'succeeded', detail: null };
    } catch (error) {
        return { status: 'failed', detail: String(getApiErrorMessage(error, 'failed')).slice(0, 500) };
    }
}
