#!/usr/bin/env python3
"""Actualiza índices y campos de un .docx con LibreOffice (UNO) y lo exporta a PDF.

Uso: lo_update_export.py <pipe_name> <docx> <pdf>

Se conecta a un soffice ya iniciado por el CLI con --accept=pipe,name=<pipe_name>.
El CLI es el dueño del proceso soffice (lo inicia y lo termina); este script solo
carga el documento, actualiza índices (TOC, figuras, tablas) y campos, y exporta.
"""
import os
import sys
import time

import uno
from com.sun.star.beans import PropertyValue


def prop(name, value):
    p = PropertyValue()
    p.Name = name
    p.Value = value
    return p


def connect(pipe_name, timeout_s=90):
    local = uno.getComponentContext()
    resolver = local.ServiceManager.createInstanceWithContext(
        "com.sun.star.bridge.UnoUrlResolver", local
    )
    url = "uno:pipe,name=%s;urp;StarOffice.ComponentContext" % pipe_name
    deadline = time.time() + timeout_s
    last = None
    while time.time() < deadline:
        try:
            return resolver.resolve(url)
        except Exception as exc:  # soffice aún arrancando
            last = exc
            time.sleep(0.5)
    raise RuntimeError("No se pudo conectar con LibreOffice: %s" % last)


def update_all(doc):
    # Los campos primero (SEQ/numeración), luego los índices; dos pasadas porque
    # los números de página cambian cuando el índice crece.
    for _ in range(2):
        try:
            doc.getTextFields().refresh()
        except Exception:
            pass
        indexes = doc.getDocumentIndexes()
        for i in range(indexes.getCount()):
            indexes.getByIndex(i).update()
        try:
            doc.refresh()
        except Exception:
            pass


def main():
    pipe_name, docx, pdf = sys.argv[1], sys.argv[2], sys.argv[3]
    ctx = connect(pipe_name)
    desktop = ctx.ServiceManager.createInstanceWithContext("com.sun.star.frame.Desktop", ctx)
    doc = desktop.loadComponentFromURL(
        uno.systemPathToFileUrl(os.path.abspath(docx)), "_blank", 0, (prop("Hidden", True),)
    )
    if doc is None:
        raise RuntimeError("LibreOffice no pudo abrir %s" % docx)
    try:
        update_all(doc)
        filter_data = uno.Any(
            "[]com.sun.star.beans.PropertyValue", (prop("ExportBookmarks", True),)
        )
        doc.storeToURL(
            uno.systemPathToFileUrl(os.path.abspath(pdf)),
            (prop("FilterName", "writer_pdf_Export"), prop("FilterData", filter_data)),
        )
    finally:
        try:
            doc.close(True)
        except Exception:
            pass
    try:
        desktop.terminate()
    except Exception:
        pass


if __name__ == "__main__":
    main()
