/** The error to show for a file that isn't a CSV, or null if it is fine. */
export function csvFileError(file) {
  return /\.csv$/i.test(file.name) ? null : `"${file.name}" isn't a CSV file. Save it as CSV and try again.`;
}
