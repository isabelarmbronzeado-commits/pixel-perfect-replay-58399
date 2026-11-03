export function statusClasses(status: string) {
  switch (status) {
    case "em_andamento":
      return "border-yellow-300 bg-yellow-100 text-yellow-950 dark:border-yellow-700 dark:bg-yellow-950/60 dark:text-yellow-200";
    case "concluido":
    case "realizado":
      return "border-green-300 bg-green-100 text-green-950 dark:border-green-700 dark:bg-green-950/60 dark:text-green-200";
    case "cancelado":
      return "border-red-300 bg-red-100 text-red-950 dark:border-red-700 dark:bg-red-950/60 dark:text-red-200";
    default:
      return "border-gray-300 bg-gray-100 text-gray-800 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200";
  }
}
