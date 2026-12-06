"""Regenerate only the 18 new LW-CONTENT-B JSON/DOCX template pairs.

Each module reuses build_templates.Form and its deterministic DOCX writer.
Existing P4, P8 and P11-ARB resources are not regenerated.
"""

from build_contentb_administrative import build as build_administrative
from build_contentb_enforcement import build as build_enforcement
from build_contentb_procedure import build as build_procedure


def build():
    build_administrative()
    build_enforcement()
    build_procedure()


if __name__ == "__main__":
    build()
