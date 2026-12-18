// Select nằm trong ô phiếu nên không cần viền riêng; ô đổi nền khi được focus.
export const cellSelectStyle = { border: '1px solid transparent', background: 'transparent', fontSize: 16, fontWeight: 500 };
// Bỏ vạch ngăn mặc định của react-select, trên phiếu nó trông như một đường kẻ ô bị đứt
export const selectParts = { IndicatorSeparator: null };
// Tên sản phẩm dài được xuống dòng thay vì bị cắt
export const wrapValue = { whiteSpace: 'normal' };
