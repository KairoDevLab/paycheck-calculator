export function paycheckSnapshot(result, input) {
  return {
    gross: result.gross,
    taxes: result.taxTotal,
    benefits: result.benefitTotal,
    net: result.net,
    partial: result.partial,
    frequency: input.frequency,
    date: input.payDate,
    work: input.workState,
    home: input.homeState,
    city: result.region?.cityName,
  };
}

export function changePerCheck(pinned, current) {
  if (pinned.frequency !== current.frequency) return null;
  return (Math.round(current.net * 100) - Math.round(pinned.net * 100)) / 100;
}
