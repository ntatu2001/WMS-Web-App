// Số thứ tự bước trong quy trình: phân bổ → xem kết quả → duyệt
const StepBadge = ({ n }) => (
  <span aria-hidden="true" style={{
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    width: 20, height: 20, borderRadius: "50%", fontSize: 12, fontWeight: 700,
    border: "1.5px solid currentColor",
  }}>{n}</span>
);

export default StepBadge;
