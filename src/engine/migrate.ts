import type { DesignDoc, Page, TemplateDef } from '../types'
import { upgradeGrade, type GradePreset } from '../engines/colorGrading/types'

/** Bentuk data tersimpan dari versi lama -> sekarang. Aman dijalankan berulang. */
export function upgradePages(pages: Page[]): Page[] {
  return pages.map((p) => ({
    ...p,
    objects: p.objects.map((o) => {
      if (o.type !== 'image') return o
      const { colorGradeConfig: old, ...rest } = o as typeof o & { colorGradeConfig?: unknown }
      return { ...rest, gradeParams: upgradeGrade(rest.gradeParams ?? old) }
    }),
  }))
}
export const upgradeDoc = <T extends DesignDoc | TemplateDef>(d: T): T => ({ ...d, pages: upgradePages(d.pages) })
export const upgradePreset = (p: GradePreset): GradePreset => ({ ...p, config: upgradeGrade(p.config)! })
