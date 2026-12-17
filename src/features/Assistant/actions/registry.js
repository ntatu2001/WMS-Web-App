import { menuItems, isMenuItemVisible } from '../../../common/config/menuConfig';

// Executes UI actions sent by the AI service. Only types listed here run; anything else is
// reported as unsupported. The backend still checks the user's token on every real API call.
export const ACTION_VERSION = 1;

// Screens the assistant may open: the sidebar's own entries, with the same role rules.
const screenFor = (path) => menuItems.find((item) => !item.isParent && item.path === path);

const executors = {
    navigate: ({ params }, { navigate, roles }) => {
        const screen = typeof params?.path === 'string' ? screenFor(params.path) : undefined;
        if (!screen) {
            return 'unsupported';
        }
        if (!isMenuItemVisible(screen, roles)) {
            return 'denied';
        }
        navigate(screen.path);
        return 'done';
    },
};

// Returns 'done' | 'denied' | 'unsupported'.
export function runUiAction(action, context) {
    const executor = action?.version === ACTION_VERSION ? executors[action.type] : undefined;
    return executor ? executor(action, context) : 'unsupported';
}
