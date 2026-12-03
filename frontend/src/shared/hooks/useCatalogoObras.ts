import { useQuery } from "@tanstack/react-query";
import { buscarCatalogoObras } from "@/shared/api/catalogoObras";

export function useCatalogoObras() {
  return useQuery({ queryKey: ["obras", "select"], queryFn: ({ signal }) => buscarCatalogoObras(signal), staleTime: 300_000 });
}
