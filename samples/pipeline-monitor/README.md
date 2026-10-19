# Application-only pipeline monitor

Upload this folder or a ZIP of its files. CRUCIBLE supplies the simulated PLC and
Modbus conduit; the application reads the injected controller host and port.
There is no additional FUXA/SCADA service and no SCADA URL dependency.

The application displays real PLC pressure, flow, trip threshold and scan values.
Its `/crucible/infrastructure` endpoint reports those reads for independent
verification. Loss of the PLC connection produces HTTP 503.

This generic application demonstrates packaging and controller connectivity.
For the full graphical pressure/pump dashboard, upload `samples/uploaded-fuxa`.
