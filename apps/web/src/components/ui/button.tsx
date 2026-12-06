import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

/**
 * Cabinet push button. `primary` (Start green) is the one action a screen is for; `attention` (amber) is for Download only.
 * Mark icons `data-icon="inline-start"` or `"inline-end"`; trailing icons are larger and nudge right on hover.
 */
const buttonVariants = cva(
  [
    "group/button inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2.5 whitespace-nowrap rounded-panel border corner-metal font-bold text-[16px] leading-[1.2] no-underline outline-none",
    "transition-[transform,box-shadow,filter,color] duration-280 ease-[cubic-bezier(.2,.7,.2,1)] will-change-transform motion-reduce:transition-none",
    "focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-3",
    "hover:not-disabled:brightness-104",
    "active:not-disabled:scale-97 active:not-disabled:shadow-button-pressed active:not-disabled:brightness-94 active:not-disabled:duration-100",
    "disabled:cursor-not-allowed disabled:border-disabled-edge disabled:bg-linear-to-b disabled:from-cabinet-floor disabled:to-disabled-bottom disabled:text-disabled-ink disabled:shadow-[inset_0_1px_0_var(--highlight)]",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:stroke-[2.2] [&_svg:not([class*='size-'])]:size-4 [&_svg[data-icon=inline-end]:not([class*='size-'])]:size-4.5",
    "[&_svg]:transition-transform [&_svg]:duration-320 [&_svg]:ease-[cubic-bezier(.34,1.56,.64,1)] motion-reduce:[&_svg]:transition-none",
    "hover:[&_svg[data-icon=inline-end]]:translate-x-1",
  ],
  {
    variants: {
      variant: {
        primary:
          "border-[rgb(46_40_33/0.288)] bg-linear-to-b from-start-green-hi via-start-green via-55% to-start-green-lo text-on-start-green shadow-button-color hover:not-disabled:shadow-[inset_0_1px_0_rgb(255_255_255/0.45),inset_0_-3px_0_rgb(46_40_33/0.144),0_6px_14px_rgb(39_106_57/0.3)]",
        attention:
          "border-[rgb(46_40_33/0.252)] bg-linear-to-b from-amber-hi via-amber via-55% to-amber-lo text-graphite shadow-button-color hover:not-disabled:shadow-[inset_0_1px_0_rgb(255_255_255/0.45),inset_0_-3px_0_rgb(46_40_33/0.144),0_6px_14px_rgb(144_101_34/0.28)]",
        secondary:
          "border-secondary-edge bg-linear-to-b from-secondary-top to-secondary-bottom text-graphite shadow-button-secondary hover:not-disabled:shadow-[inset_0_1px_0_var(--highlight),inset_0_-2px_0_rgb(46_40_33/0.043),0_6px_14px_rgb(46_40_33/0.16)]",
      },
      size: {
        default: "min-h-12 px-5.5",
        icon: "size-12 [&_svg:not([class*='size-'])]:size-4.5 [&_svg]:stroke-2",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
