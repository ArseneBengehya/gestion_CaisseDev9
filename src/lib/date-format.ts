export const formatDateJJMMAAAA = (value: string): string => {
  const datePart = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (datePart) {
    const [, year, month, day] = datePart;
    const parsedDate = new Date(Number(year), Number(month) - 1, Number(day));
    if (
      parsedDate.getFullYear() === Number(year) &&
      parsedDate.getMonth() === Number(month) - 1 &&
      parsedDate.getDate() === Number(day)
    ) {
      return `${day}-${month}-${year}`;
    }
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
};
