"use client"

import Link from "next/link"
import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { useTerms } from "@/hooks/use-terms"

// The terms gate (design §16.4, AC-5k.4). Opened before the first build,
// and again when the server answers 428 `terms_required`: three labelled
// checkboxes, the xStock attestation only when the action touches xStocks.
// Continue stays disabled until every required box is checked; accepting
// stores the record and resumes the action that opened the gate.

/** True when the user must pass the gate before building. */
export function needsTermsGate(
  terms: { accepted: boolean; xstockAttested: boolean },
  touchesXStock: boolean
): boolean {
  return !terms.accepted || (touchesXStock && !terms.xstockAttested)
}

function Box({
  id,
  checked,
  onChange,
  children,
}: {
  id: string
  checked: boolean
  onChange: (v: boolean) => void
  children: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
        className="mt-0.5"
      />
      <Label htmlFor={id} className="text-sm leading-snug font-normal">
        {children}
      </Label>
    </div>
  )
}

export function TermsGate({
  open,
  onOpenChange,
  touchesXStock,
  onAccepted,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  touchesXStock: boolean
  /** Called after the record is stored; resumes the original action. */
  onAccepted: () => void
}) {
  const terms = useTerms()
  const id = useId()
  const [tos, setTos] = useState(false)
  const [jurisdiction, setJurisdiction] = useState(false)
  const [xstock, setXstock] = useState(false)
  const ready = tos && jurisdiction && (!touchesXStock || xstock)

  function accept() {
    if (!ready) return
    terms.accept({ xstockAttested: touchesXStock && xstock })
    onOpenChange(false)
    onAccepted()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Before your first transaction</DialogTitle>
          <DialogDescription>
            Cantle is non-custodial: you sign every transaction, and it runs on
            the venue you picked. Please confirm the following.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Box id={`${id}-tos`} checked={tos} onChange={setTos}>
            I accept the{" "}
            <Link
              href="/terms"
              target="_blank"
              className="text-primary underline"
            >
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link
              href="/risk"
              target="_blank"
              className="text-primary underline"
            >
              Risk Disclosures
            </Link>
          </Box>
          <Box
            id={`${id}-jurisdiction`}
            checked={jurisdiction}
            onChange={setJurisdiction}
          >
            I am not located in or a resident of a restricted jurisdiction
          </Box>
          {touchesXStock ? (
            <Box id={`${id}-xstock`} checked={xstock} onChange={setXstock}>
              I am not a US person and not located in the US, Canada, the UK, or
              Australia
            </Box>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={accept} disabled={!ready}>
            Continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
