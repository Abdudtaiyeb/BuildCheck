"""Bootstrap for the local Linux folder release."""

import os
import sys

from buildcheck import backup
from buildcheck.__main__ import main

if __name__ == "__main__":
    # External GTK and MongoDB processes should use the host loader paths.
    if "LD_LIBRARY_PATH_ORIG" in os.environ:
        os.environ["LD_LIBRARY_PATH"] = os.environ["LD_LIBRARY_PATH_ORIG"]
    else:
        os.environ.pop("LD_LIBRARY_PATH", None)
    if sys.argv[1:2] in (["backup"], ["check"], ["recover"]):
        backup.cli()
    else:
        main()
