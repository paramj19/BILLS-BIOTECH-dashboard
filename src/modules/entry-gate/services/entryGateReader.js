import { loadEntryGateState } from './entryGateStorage'

/**
 * Public read-only interface allowing downstream modules (such as Warehouse)
 * to inspect incoming material arrivals recorded at the Entry Gate without
 * coupling to Entry Gate UI components or React context.
 */
export function getIncomingMaterialArrivals() {
  const gateState = loadEntryGateState()
  return (gateState.materials ?? [])
    .filter((item) => item.direction === 'Incoming')
    .map((item) => ({
      gateEntryId: item.id,
      poNumber: item.poNumber,
      supplierName: item.supplierName,
      category: item.category,
      materialDescription: item.materialDescription,
      vehicleNumber: item.vehicleNumber,
      driverDetails: item.driverDetails,
      packageCount: item.packageCount,
      gateArrivalTime: item.arrivalTime,
      gateStatus: item.status,
      gateRemarks: item.remarks,
    }))
}
