export default function StyledSelect({ className = '', children, ...props }) {
  return (
    <select
      {...props}
      className={`w-full h-10 rounded-xl bg-slate-950 border border-slate-700 px-3 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors cursor-pointer ${className}`}
    >
      {children}
    </select>
  );
}
